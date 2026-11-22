import { Posting } from "../models/Posting.js";
import { Initiative } from "../models/Initiative.js";
import { Gallery } from "../models/Gallery.js";
import { Testimonial } from "../models/Testimonial.js";
import { Blog } from "../models/Blog.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { uniqueSlug } from "../utils/slugify.js";
import { sanitizeRichText, plainTextToHtml } from "../utils/sanitize.js";
import { MediaService } from "./media.service.js";
import { POSTING_CARD_FIELDS, POSTING_TIMELINE_SORT } from "./site.service.js";

const INITIATIVE_CARD_FIELDS = "title slug summary category status year coverImage order";
const WRITING_FIELDS = "type title slug excerpt content featuredImage media publishedAt readingTimeMinutes";

const notFound = () => new ApiError(HTTP_STATUS.NOT_FOUND, "Posting not found");

const sanitiseSections = (sections = []) =>
  sections.map((section) =>
    ["richtext", "imageText"].includes(section.type)
      ? { ...section, data: { ...section.data, body: sanitizeRichText(section.data.body) } }
      : section
  );

const prepare = (data) => ({
  ...data,
  endDate: data.isCurrent ? null : data.endDate,
  overview: sanitizeRichText(data.overview),
  customSections: sanitiseSections(data.customSections),
  published: data.status === "published",
});

const ensureSlugFree = async (slug, excludeId) => {
  const query = excludeId ? { slug, _id: { $ne: excludeId } } : { slug };
  if (await Posting.exists(query)) {
    throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, "Please correct the highlighted fields", [
      { field: "slug", message: "Another posting already uses this web address" },
    ]);
  }
};

/*
 * Only one posting can be current. Saving one as current clears the flag
 * on the others; their places are returned so the admin can add end dates.
 */
const clearOtherCurrent = async (posting) => {
  if (!posting.isCurrent) return [];
  const others = await Posting.find({ _id: { $ne: posting._id }, isCurrent: true })
    .select("place")
    .lean();
  if (others.length) {
    await Posting.updateMany({ _id: { $in: others.map((o) => o._id) } }, { $set: { isCurrent: false } });
  }
  return others.map((other) => other.place);
};

/* Before the migration runs, show legacy fields in their new places. */
const withLegacyFallbacks = (posting) => ({
  ...posting,
  overview: posting.overview || plainTextToHtml(posting.story),
  highlights: posting.highlights?.length ? posting.highlights : posting.metrics || [],
  workEntries: posting.workEntries?.length
    ? posting.workEntries
    : (posting.milestones || []).map((m) => ({
        kind: "timeline",
        title: m.title,
        period: m.period,
        body: m.description,
      })),
});

const LEGACY_FIELDS = [
  "story",
  "metrics",
  "milestones",
  "initiatives",
  "linkedInitiatives",
  "photos",
  "quote",
  "published",
];

const omitLegacy = (posting) =>
  Object.fromEntries(Object.entries(posting).filter(([key]) => !LEGACY_FIELDS.includes(key)));

const publicTimeline = () =>
  Posting.find({ status: "published" }).sort(POSTING_TIMELINE_SORT).select(POSTING_CARD_FIELDS).lean();

export class PostingService {
  static async createPosting(data) {
    const payload = prepare(data);
    if (payload.slug) await ensureSlugFree(payload.slug);
    else payload.slug = await uniqueSlug(Posting, payload.place, { fallback: "posting" });

    const posting = await Posting.create(payload);
    const switchedOffCurrent = await clearOtherCurrent(posting);
    return { ...posting.toObject(), switchedOffCurrent };
  }

  static async updatePosting(id, data) {
    const existing = await Posting.findById(id).lean();
    if (!existing) throw notFound();

    const payload = { ...prepare(data), isSample: false };
    if (payload.slug && payload.slug !== existing.slug) await ensureSlugFree(payload.slug, id);
    else delete payload.slug;

    const updated = await Posting.findByIdAndUpdate(
      id,
      { $set: payload },
      { new: true, runValidators: true }
    ).lean();
    const switchedOffCurrent = await clearOtherCurrent(updated);
    await MediaService.destroyRemoved(existing, updated);
    return { ...updated, switchedOffCurrent };
  }

  static async deletePosting(id) {
    const posting = await Posting.findById(id).lean();
    if (!posting) throw notFound();

    const [initiatives, photos, testimonials] = await Promise.all([
      Initiative.countDocuments({ posting: id }),
      Gallery.countDocuments({ posting: id }),
      Testimonial.countDocuments({ posting: id }),
    ]);

    if (initiatives + photos + testimonials > 0) {
      throw new ApiError(
        HTTP_STATUS.CONFLICT,
        `This posting still has ${initiatives} initiative(s), ${photos} photo(s) and ${testimonials} testimonial(s). Delete them first, or set the posting to draft instead.`
      );
    }

    await Posting.deleteOne({ _id: id });
    await Blog.updateMany({ posting: id }, { $set: { posting: null } });
    await MediaService.destroyAll(posting);
  }

  static async getAdminPostings() {
    const postings = await Posting.find()
      .sort(POSTING_TIMELINE_SORT)
      .select(`${POSTING_CARD_FIELDS} status updatedAt isSample`)
      .lean();
    const count = (Model) =>
      Model.aggregate([
        { $match: { posting: { $ne: null } } },
        { $group: { _id: "$posting", n: { $sum: 1 } } },
      ]);
    const [initiatives, photos, testimonials, posts] = await Promise.all(
      [Initiative, Gallery, Testimonial, Blog].map(count)
    );
    const lookup = (rows) => new Map(rows.map((row) => [String(row._id), row.n]));
    const maps = {
      initiatives: lookup(initiatives),
      photos: lookup(photos),
      testimonials: lookup(testimonials),
      posts: lookup(posts),
    };

    return postings.map((posting) => ({
      ...posting,
      counts: Object.fromEntries(
        Object.entries(maps).map(([key, map]) => [key, map.get(String(posting._id)) || 0])
      ),
    }));
  }

  static async getAdminPosting(id) {
    const posting = await Posting.findById(id).lean();
    if (!posting) throw notFound();
    return withLegacyFallbacks(posting);
  }

  static async getPublicPostings() {
    return publicTimeline();
  }

  /* Everything a posting page needs, in one request. Drafts only in preview. */
  static async getPostingPage(slug, { preview = false } = {}) {
    const posting = await Posting.findOne(preview ? { slug } : { slug, status: "published" }).lean();
    if (!posting) throw notFound();

    const visible = preview ? {} : { published: true };
    const [initiatives, photos, testimonials, writings, timeline] = await Promise.all([
      Initiative.find({ posting: posting._id, ...visible })
        .sort({ order: 1, createdAt: 1 })
        .select(INITIATIVE_CARD_FIELDS)
        .lean(),
      Gallery.find({ posting: posting._id, ...visible })
        .sort({ order: 1, createdAt: 1 })
        .select("image alt caption title album")
        .lean(),
      Testimonial.find({ posting: posting._id, ...(preview ? {} : { status: "published" }) })
        .sort({ order: 1, createdAt: 1 })
        .lean(),
      Blog.find({ posting: posting._id, status: "published" })
        .sort({ publishedAt: -1 })
        .limit(6)
        .select(WRITING_FIELDS)
        .lean(),
      publicTimeline(),
    ]);

    // Timeline is newest first: the older posting is "previous".
    const index = timeline.findIndex((item) => String(item._id) === String(posting._id));
    const neighbour = (i) => (index >= 0 && timeline[i] ? timeline[i] : null);

    return {
      ...omitLegacy(withLegacyFallbacks(posting)),
      initiatives,
      photos,
      testimonials,
      writings: writings.map(({ content, ...rest }) =>
        rest.type === "update" ? { ...rest, content } : rest
      ),
      previous: neighbour(index + 1),
      next: index > 0 ? neighbour(index - 1) : null,
    };
  }

  static async getInitiativePage(postingSlug, initiativeSlug, { preview = false } = {}) {
    const posting = await Posting.findOne(
      preview ? { slug: postingSlug } : { slug: postingSlug, status: "published" }
    )
      .select("place slug designation startDate endDate isCurrent")
      .lean();
    if (!posting) throw notFound();

    const visible = preview ? {} : { published: true };
    const initiative = await Initiative.findOne({
      slug: initiativeSlug,
      posting: posting._id,
      ...visible,
    }).lean();
    if (!initiative) throw new ApiError(HTTP_STATUS.NOT_FOUND, "Initiative not found");

    const siblings = await Initiative.find({ posting: posting._id, _id: { $ne: initiative._id }, ...visible })
      .sort({ order: 1, createdAt: 1 })
      .limit(6)
      .select(INITIATIVE_CARD_FIELDS)
      .lean();

    return { initiative, posting, siblings };
  }
}
