import mongoose from "mongoose";
import { Initiative } from "../models/Initiative.js";
import { Gallery } from "../models/Gallery.js";
import { Testimonial } from "../models/Testimonial.js";
import { Posting } from "../models/Posting.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { uniqueSlug } from "../utils/slugify.js";
import { sanitizeRichText } from "../utils/sanitize.js";
import { MediaService } from "./media.service.js";

const assertPosting = async (id) => {
  if (!(await Posting.exists({ _id: id }))) {
    throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, "Please correct the highlighted fields", [
      { field: "posting", message: "Choose an existing posting" },
    ]);
  }
};

const nextOrder = async (Model, posting) => {
  const last = await Model.findOne({ posting }).sort({ order: -1 }).select("order").lean();
  return (last?.order ?? -1) + 1;
};

/*
 * Initiatives, gallery photos and testimonials all belong to a posting
 * and share the same create / update / delete / reorder behaviour.
 */
const collection = (Model, label, { prepare = (data) => data, onCreate } = {}) => ({
  async list({ posting } = {}) {
    const query = posting && mongoose.Types.ObjectId.isValid(posting) ? { posting } : {};
    return Model.find(query)
      .sort({ posting: 1, order: 1, createdAt: 1 })
      .populate("posting", "place slug")
      .lean();
  },

  async get(id) {
    const doc = await Model.findById(id).lean();
    if (!doc) throw new ApiError(HTTP_STATUS.NOT_FOUND, `${label} not found`);
    return doc;
  },

  async create(data) {
    await assertPosting(data.posting);
    const doc = { ...prepare(data), order: await nextOrder(Model, data.posting) };
    if (onCreate) await onCreate(doc);
    return Model.create(doc);
  },

  async update(id, data) {
    const existing = await this.get(id);
    if (data.posting) await assertPosting(data.posting);
    const updated = await Model.findByIdAndUpdate(
      id,
      { $set: prepare(data, existing) },
      { new: true, runValidators: true }
    ).lean();
    await MediaService.destroyRemoved(existing, updated);
    return updated;
  },

  async remove(id) {
    const existing = await this.get(id);
    await Model.deleteOne({ _id: id });
    await MediaService.destroyAll(existing);
  },

  async reorder(ids) {
    await Model.bulkWrite(
      ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { $set: { order } } } }))
    );
  },
});

export const InitiativeService = {
  ...collection(Initiative, "Initiative", {
    prepare: (data) => ({ ...data, content: sanitizeRichText(data.content) }),
    onCreate: async (doc) => {
      doc.slug = await uniqueSlug(Initiative, doc.title, { fallback: "initiative" });
    },
  }),

  /* Old /initiatives/:slug links: find which posting the initiative belongs to. */
  async findLegacy(slug) {
    const initiative = await Initiative.findOne({ slug, published: true })
      .select("slug posting")
      .populate("posting", "slug status")
      .lean();
    if (!initiative?.posting || initiative.posting.status !== "published") {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, "Initiative not found");
    }
    return { slug: initiative.slug, postingSlug: initiative.posting.slug };
  },
};

export const GalleryService = {
  ...collection(Gallery, "Photo"),

  async bulkCreate({ posting, album, items }) {
    await assertPosting(posting);
    const start = await nextOrder(Gallery, posting);
    return Gallery.insertMany(
      items.map((item, i) => ({ ...item, posting, album, order: start + i, published: true }))
    );
  },

  /* Archive of photos from published postings, optionally filtered by one posting. */
  async getPublic({ posting, page = 1, limit = 30 }) {
    const postings = await Posting.find({ status: "published" })
      .select("place slug startDate isCurrent")
      .sort({ isCurrent: -1, startDate: -1 })
      .lean();
    const selected = posting ? postings.filter((p) => p.slug === posting) : postings;

    const query = { published: true, posting: { $in: selected.map((p) => p._id) } };
    const [items, total, perPosting] = await Promise.all([
      Gallery.find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("image alt caption title album posting")
        .populate("posting", "place slug")
        .lean(),
      Gallery.countDocuments(query),
      Gallery.aggregate([
        { $match: { published: true, posting: { $in: postings.map((p) => p._id) } } },
        { $group: { _id: "$posting", n: { $sum: 1 } } },
      ]),
    ]);

    const counts = new Map(perPosting.map((row) => [String(row._id), row.n]));
    const filters = postings
      .filter((p) => counts.get(String(p._id)))
      .map((p) => ({ slug: p.slug, place: p.place, count: counts.get(String(p._id)) }));

    return { items, total, filters };
  },
};

export const TestimonialService = collection(Testimonial, "Testimonial");
