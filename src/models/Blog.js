import mongoose from "mongoose";
import { imageSubSchema, seoSubSchema, PUBLISH_STATUS } from "./shared.js";

export const POST_TYPES = ["update", "article"];

const feedImageSchema = new mongoose.Schema(
  {
    image: { type: imageSubSchema, required: true },
    alt: { type: String, trim: true, default: "" },
    caption: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const mediaSchema = new mongoose.Schema(
  {
    images: { type: [feedImageSchema], default: [] },
    video: {
      type: new mongoose.Schema(
        {
          provider: { type: String, enum: ["youtube", "vimeo"], required: true },
          videoId: { type: String, required: true },
          url: String,
          title: { type: String, default: "" },
        },
        { _id: false }
      ),
      default: null,
    },
    link: {
      type: new mongoose.Schema(
        {
          url: { type: String, required: true },
          title: { type: String, required: true },
          description: { type: String, default: "" },
          siteName: { type: String, default: "" },
          image: { type: imageSubSchema, default: null },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { _id: false }
);

/*
 * A post is either a short "update" (feed item, no title needed) or a
 * long-form "article". Documents created before the redesign are articles.
 */
const blogSchema = new mongoose.Schema(
  {
    type: { type: String, enum: POST_TYPES, default: "article", index: true },
    // Articles require a title; that rule lives in the validator.
    title: { type: String, trim: true, default: "" },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    excerpt: { type: String, trim: true, default: "" },
    content: { type: String, default: "" },
    featuredImage: { type: imageSubSchema, default: null },
    gallery: [imageSubSchema],
    media: { type: mediaSchema, default: () => ({}) },
    posting: { type: mongoose.Schema.Types.ObjectId, ref: "Posting", default: null, index: true },
    category: { type: String, trim: true, default: "", index: true },
    tags: { type: [String], index: true, default: [] },
    author: { type: String, default: "Abhishek Surana, IAS" },
    status: { type: String, enum: PUBLISH_STATUS, default: "draft", index: true },
    featured: { type: Boolean, default: false, index: true },
    isPinned: { type: Boolean, default: false, index: true },
    allowComments: { type: Boolean, default: true },
    allowReactions: { type: Boolean, default: true },
    publishedAt: { type: Date, default: null },
    readingTimeMinutes: { type: Number, default: 1 },
    seo: { type: seoSubSchema, default: () => ({}) },
    isSample: { type: Boolean, default: false },
  },
  { timestamps: true }
);

blogSchema.index({ status: 1, publishedAt: -1, _id: -1 });

export const Blog = mongoose.model("Blog", blogSchema);
