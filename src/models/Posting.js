import mongoose from "mongoose";
import { imageSubSchema, seoSubSchema, PUBLISH_STATUS } from "./shared.js";

export const POSTING_ACCENTS = ["emerald", "terracotta", "indigo", "ochre", "rose", "slate"];

/* Built-in sections of a posting page, in their default order. */
export const POSTING_SECTIONS = [
  "overview",
  "work",
  "initiatives",
  "photos",
  "videos",
  "links",
  "documents",
  "testimonials",
  "writings",
];

export const WORK_KINDS = ["role", "responsibility", "reflection", "timeline"];
export const CUSTOM_SECTION_TYPES = ["richtext", "imageText", "quote", "embed", "cards"];

const labelValueSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const milestoneSchema = new mongoose.Schema(
  {
    period: { type: String, trim: true, default: "" },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const workEntrySchema = new mongoose.Schema(
  {
    kind: { type: String, enum: WORK_KINDS, default: "timeline" },
    title: { type: String, required: true, trim: true },
    period: { type: String, trim: true, default: "" },
    body: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

/* Legacy: work embedded in the posting before initiatives got their own pages. */
const postingInitiativeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, trim: true, default: "" },
    summary: { type: String, trim: true, default: "" },
    impact: { type: String, trim: true, default: "" },
    image: { type: imageSubSchema, default: null },
  },
  { _id: false }
);

/* Legacy: photos now live in the Gallery collection with a posting reference. */
const photoSchema = new mongoose.Schema(
  {
    image: { type: imageSubSchema, required: true },
    caption: { type: String, trim: true, default: "" },
    credit: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

/* Uploaded videos load only on click; embeds are YouTube or Vimeo only. */
const videoSchema = new mongoose.Schema(
  {
    source: { type: String, enum: ["upload", "youtube", "vimeo"], required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    youtubeId: { type: String, default: "" },
    vimeoId: { type: String, default: "" },
    video: { type: imageSubSchema, default: null },
    duration: { type: Number, default: 0 },
    thumbnail: { type: imageSubSchema, default: null },
  },
  { _id: false }
);

const linkSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["news", "link"], default: "news" },
    title: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    source: { type: String, trim: true, default: "" },
    date: { type: Date, default: null },
    description: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    date: { type: Date, default: null },
    file: { type: imageSubSchema, required: true },
  },
  { _id: false }
);

/* `data` is validated per type by the posting validator. */
const customSectionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    type: { type: String, enum: CUSTOM_SECTION_TYPES, required: true },
    title: { type: String, trim: true, default: "" },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false, minimize: false }
);

const postingSchema = new mongoose.Schema(
  {
    place: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    designation: { type: String, required: true, trim: true },
    department: { type: String, trim: true, default: "" },
    region: { type: String, trim: true, default: "" },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    isCurrent: { type: Boolean, default: false },
    tagline: { type: String, trim: true, default: "" },
    summary: { type: String, trim: true, default: "" },
    overview: { type: String, default: "" },
    story: { type: String, trim: true, default: "" },
    quote: {
      text: { type: String, trim: true, default: "" },
      attribution: { type: String, trim: true, default: "" },
    },
    accent: { type: String, enum: POSTING_ACCENTS, default: "emerald" },
    coverImage: { type: imageSubSchema, default: null },
    coverCredit: { type: String, trim: true, default: "" },
    highlights: [labelValueSchema],
    workEntries: [workEntrySchema],
    videos: [videoSchema],
    links: [linkSchema],
    documents: [documentSchema],
    customSections: [customSectionSchema],
    sectionOrder: { type: [String], default: [] },
    hiddenSections: { type: [String], default: [] },
    status: { type: String, enum: PUBLISH_STATUS, default: "draft", index: true },
    order: { type: Number, default: 0 },
    seo: { type: seoSubSchema, default: () => ({}) },
    // Legacy fields, kept for compatibility (copied by the redesign migration).
    metrics: [labelValueSchema],
    milestones: [milestoneSchema],
    initiatives: [postingInitiativeSchema],
    linkedInitiatives: [{ type: mongoose.Schema.Types.ObjectId, ref: "Initiative" }],
    photos: [photoSchema],
    published: { type: Boolean, default: false, index: true },
    isSample: { type: Boolean, default: false },
  },
  { timestamps: true }
);

postingSchema.index({ status: 1, startDate: -1 });

/*
 * Stored in its own collection: the database already holds an older,
 * unrelated "postings" collection (different shape) from an earlier
 * version of the platform.
 */
export const Posting = mongoose.model("Posting", postingSchema, "journey_postings");
