import { Profile } from "../models/Profile.js";
import { Posting } from "../models/Posting.js";
import { Blog } from "../models/Blog.js";
import { Comment } from "../models/Comment.js";
import { Initiative } from "../models/Initiative.js";
import { sanitizeRichText } from "../utils/sanitize.js";
import { MediaService } from "./media.service.js";

const PUBLIC_FIELDS = [
  "officerName",
  "displayName",
  "designation",
  "location",
  "cadre",
  "batch",
  "portrait",
  "aboutPortrait",
  "shortBio",
  "aboutContent",
  "education",
  "awards",
  "socialLinks",
  "footerNote",
  "officialServicesLink",
  "defaultSeoImage",
  "commentsEnabled",
  "reactionsEnabled",
  "updatedAt",
];

export const POSTING_CARD_FIELDS =
  "place slug designation department startDate endDate isCurrent summary coverImage order";

/* Newest first; the current posting always leads. */
export const POSTING_TIMELINE_SORT = { isCurrent: -1, startDate: -1, order: 1, createdAt: -1 };

const pick = (source, fields) =>
  Object.fromEntries(fields.filter((key) => source[key] !== undefined).map((key) => [key, source[key]]));

export class SiteService {
  /* Never creates content: an empty database simply returns schema defaults. */
  static async getSettings() {
    const settings = await Profile.findOne({ isSingleton: true }).lean();
    return settings || new Profile({ isSingleton: true }).toObject();
  }

  static async getInteractionSwitches() {
    const { commentsEnabled = true, reactionsEnabled = true } = await SiteService.getSettings();
    return { commentsEnabled, reactionsEnabled };
  }

  static async getPublicSite() {
    const [settings, postings, articles] = await Promise.all([
      SiteService.getSettings(),
      Posting.find({ status: "published" }).sort(POSTING_TIMELINE_SORT).select(POSTING_CARD_FIELDS).lean(),
      Blog.find({ status: "published", type: { $ne: "update" } })
        .sort({ featured: -1, publishedAt: -1 })
        .limit(4)
        .select("title slug excerpt featuredImage publishedAt readingTimeMinutes featured")
        .lean(),
    ]);

    return {
      settings: pick(settings, PUBLIC_FIELDS),
      currentPosting: postings.find((posting) => posting.isCurrent) || null,
      postings,
      articles,
    };
  }

  static async updateSettings(data) {
    const before = await Profile.findOne({ isSingleton: true }).lean();
    const payload = { ...data };
    if (payload.aboutContent !== undefined) payload.aboutContent = sanitizeRichText(payload.aboutContent);

    const updated = await Profile.findOneAndUpdate(
      { isSingleton: true },
      { $set: payload },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();

    if (before) await MediaService.destroyRemoved(before, updated);
    return updated;
  }

  static async getDashboard() {
    const [pendingComments, drafts, postings, published, recentComments, recentDrafts] = await Promise.all([
      Comment.countDocuments({ status: "pending" }),
      Blog.countDocuments({ status: "draft" }),
      Posting.countDocuments({}),
      Blog.countDocuments({ status: "published" }),
      Comment.find({ status: "pending" })
        .sort("-createdAt")
        .limit(5)
        .populate("blog", "title slug type")
        .lean(),
      Blog.find({ status: "draft" })
        .sort("-updatedAt")
        .limit(5)
        .select("title type content updatedAt")
        .lean(),
    ]);

    return { counts: { pendingComments, drafts, postings, published }, recentComments, recentDrafts };
  }

  /* Public addresses for the build-time sitemap. */
  static async getSitemapEntries() {
    const [postings, writings, initiatives] = await Promise.all([
      Posting.find({ status: "published" }).select("slug updatedAt").lean(),
      Blog.find({ status: "published" }).select("slug updatedAt").lean(),
      Initiative.find({ published: true, posting: { $ne: null } })
        .select("slug posting updatedAt")
        .populate("posting", "slug status")
        .lean(),
    ]);
    return {
      postings: postings.map(({ slug, updatedAt }) => ({ slug, updatedAt })),
      writings: writings.map(({ slug, updatedAt }) => ({ slug, updatedAt })),
      initiatives: initiatives
        .filter((item) => item.posting?.status === "published")
        .map((item) => ({ slug: item.slug, postingSlug: item.posting.slug, updatedAt: item.updatedAt })),
    };
  }
}
