import mongoose from "mongoose";

export const imageSubSchema = new mongoose.Schema(
  {
    public_id: { type: String, required: true },
    secure_url: { type: String, required: true },
    width: Number,
    height: Number,
    format: String,
    resource_type: String,
    bytes: Number,
  },
  { _id: false }
);

export const seoSubSchema = new mongoose.Schema(
  {
    metaTitle: String,
    metaDescription: String,
    ogImage: String,
    keywords: [String],
  },
  { _id: false }
);

export const PUBLISH_STATUS = ["draft", "published"];
