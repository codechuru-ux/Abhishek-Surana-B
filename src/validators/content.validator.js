import { z } from "zod";
import { text, optionalText, objectId, nullableImage, imageRef, booleanish } from "./common.js";

const metric = z.object({
  label: text(60).min(1, "Label is required"),
  value: text(40).min(1, "Value is required"),
});

export const saveInitiativeSchema = z.object({
  body: z.object({
    posting: objectId,
    title: text(160).min(3, "Title is required"),
    summary: optionalText(600),
    content: z.string().max(60000).optional().default(""),
    category: optionalText(60),
    status: z.enum(["ongoing", "completed", "upcoming"]).default("ongoing"),
    year: z
      .union([z.literal(""), z.string().regex(/^\d{4}$/, "Year must be 4 digits")])
      .optional()
      .default(""),
    location: optionalText(120),
    coverImage: nullableImage,
    gallery: z.array(imageRef).max(30).optional().default([]),
    metrics: z.array(metric).max(8).optional().default([]),
    published: booleanish.optional().default(false),
  }),
});

const galleryFields = {
  posting: objectId,
  title: optionalText(160),
  alt: optionalText(300),
  caption: optionalText(300),
  album: optionalText(80),
  published: booleanish.optional().default(true),
};

export const createGallerySchema = z.object({
  body: z.object({ ...galleryFields, image: imageRef }),
});

export const bulkGallerySchema = z.object({
  body: z.object({
    posting: objectId,
    album: optionalText(80),
    items: z
      .array(z.object({ image: imageRef, alt: optionalText(300), caption: optionalText(300) }))
      .min(1)
      .max(50),
  }),
});

export const updateGallerySchema = z.object({
  body: z.object(galleryFields).partial(),
});

export const saveTestimonialSchema = z.object({
  body: z.object({
    posting: objectId,
    name: text(100).min(2, "Name is required"),
    role: optionalText(160),
    quote: text(1500).min(5, "Write the quote"),
    photo: nullableImage,
    status: z.enum(["draft", "published"]).default("draft"),
  }),
});
