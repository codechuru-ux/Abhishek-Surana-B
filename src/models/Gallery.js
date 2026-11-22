import mongoose from "mongoose";
import { imageSubSchema } from "./shared.js";

const gallerySchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: "" },
    image: { type: imageSubSchema, required: true },
    alt: { type: String, trim: true, default: "" },
    caption: { type: String, trim: true, default: "" },
    posting: { type: mongoose.Schema.Types.ObjectId, ref: "Posting", default: null, index: true },
    album: { type: String, trim: true, default: "" },
    category: { type: String, trim: true, default: "", index: true },
    location: { type: String, default: "" },
    year: { type: String, default: "" },
    featured: { type: Boolean, default: false, index: true },
    order: { type: Number, default: 0 },
    published: { type: Boolean, default: true, index: true },
    migratedFrom: { type: String, default: undefined, index: { sparse: true } },
  },
  { timestamps: true }
);

gallerySchema.index({ published: 1, order: 1, createdAt: -1 });

export const Gallery = mongoose.model("Gallery", gallerySchema);
