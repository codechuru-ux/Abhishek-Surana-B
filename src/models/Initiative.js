import mongoose from "mongoose";
import { imageSubSchema, seoSubSchema } from "./shared.js";

const metricSchema = new mongoose.Schema(
  {
    label: { type: String, required: true },
    value: { type: String, required: true },
    icon: String,
  },
  { _id: false }
);

/*
 * An initiative belongs to one posting and has its own page at
 * /postings/:postingSlug/initiatives/:slug. Fields that used to be
 * required (problem, solution, …) are optional; `content` is the
 * rich-text body for new initiatives.
 */
const initiativeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    posting: { type: mongoose.Schema.Types.ObjectId, ref: "Posting", default: null, index: true },
    summary: { type: String, trim: true, default: "" },
    content: { type: String, default: "" },
    category: { type: String, trim: true, default: "", index: true },
    status: { type: String, enum: ["ongoing", "completed", "upcoming"], default: "ongoing" },
    year: { type: String, default: "" },
    location: { type: String, default: "" },
    coverImage: { type: imageSubSchema, default: null },
    gallery: [imageSubSchema],
    problem: { type: String, default: "" },
    solution: { type: String, default: "" },
    implementation: { type: String, default: "" },
    impact: { type: String, default: "" },
    metrics: [metricSchema],
    featured: { type: Boolean, default: false, index: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: false, index: true },
    seo: { type: seoSubSchema, default: () => ({}) },
    migratedFrom: { type: String, default: undefined, index: { sparse: true } },
  },
  { timestamps: true }
);

initiativeSchema.index({ published: 1, order: 1, createdAt: -1 });

export const Initiative = mongoose.model("Initiative", initiativeSchema);
