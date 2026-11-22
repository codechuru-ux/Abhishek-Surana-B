import mongoose from "mongoose";
import { imageSubSchema, PUBLISH_STATUS } from "./shared.js";

const testimonialSchema = new mongoose.Schema(
  {
    posting: { type: mongoose.Schema.Types.ObjectId, ref: "Posting", required: true, index: true },
    name: { type: String, required: true, trim: true },
    role: { type: String, trim: true, default: "" },
    quote: { type: String, required: true, trim: true },
    photo: { type: imageSubSchema, default: null },
    status: { type: String, enum: PUBLISH_STATUS, default: "draft", index: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

testimonialSchema.index({ posting: 1, status: 1, order: 1 });

export const Testimonial = mongoose.model("Testimonial", testimonialSchema);
