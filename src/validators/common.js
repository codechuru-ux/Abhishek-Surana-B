import { z } from "zod";
import { env } from "../config/env.js";
import { parseVideoEmbed } from "../utils/embed.js";

export const text = (max) => z.string().trim().max(max);
export const optionalText = (max) => text(max).optional().default("");

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid reference");
export const nullableObjectId = z.preprocess(
  (val) => (val === "" || val === undefined ? null : val),
  objectId.nullable()
);

export const httpUrl = z
  .string()
  .trim()
  .max(1000)
  .url("Enter a full web address starting with https://")
  .refine((value) => /^https?:\/\//i.test(value), "Only http and https links are allowed");

export const optionalHttpUrl = z.preprocess(
  (val) => (val === null || val === undefined ? "" : val),
  z.union([z.literal(""), httpUrl])
);

export const optionalDate = z.preprocess(
  (val) => (val === "" || val === undefined ? null : val),
  z.coerce.date().nullable()
);

export const slugField = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only");

const STATIC_IMAGE = /^\/images\/[A-Za-z0-9_/-]+\.(?:png|jpe?g|webp|avif|svg)$/;

const isOwnCloudinary = (url, resourceType) =>
  url.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload/`);

/*
 * Media must be uploaded through the admin panel into our own Cloudinary
 * account. Legacy site images that ship with the frontend (`/images/...`)
 * are accepted as `public_id: "static:<path>"`.
 */
export const mediaRef = (resourceType = "image") =>
  z
    .object({
      public_id: z.string().trim().min(1).max(300),
      secure_url: z.string().trim().min(1).max(1000),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      format: z.string().max(20).optional(),
      resource_type: z.string().max(10).optional(),
      bytes: z.number().int().nonnegative().optional(),
    })
    .strip()
    .refine(
      (asset) =>
        !asset.public_id.includes("..") &&
        (isOwnCloudinary(asset.secure_url, resourceType) ||
          (resourceType === "image" &&
            STATIC_IMAGE.test(asset.secure_url) &&
            asset.public_id === `static:${asset.secure_url}`)),
      "Media must be uploaded through the admin panel"
    );

export const imageRef = mediaRef("image");
export const nullableImage = imageRef.nullable().optional().default(null);

/* A YouTube or Vimeo link, normalised to { provider, videoId, url }. */
export const videoEmbed = z
  .object({
    url: httpUrl,
    title: optionalText(160),
  })
  .transform((value, ctx) => {
    const parsed = parseVideoEmbed(value.url);
    if (!parsed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message: "Only YouTube and Vimeo links can be embedded",
      });
      return z.NEVER;
    }
    return { ...value, ...parsed };
  });

export const linkCard = z.object({
  url: httpUrl,
  title: text(200).min(1, "Link title is required"),
  description: optionalText(400),
  siteName: optionalText(80),
  image: nullableImage,
});

export const booleanish = z.preprocess(
  (val) => (val === "true" ? true : val === "false" ? false : val),
  z.boolean()
);

export const reorderSchema = z.object({
  body: z.object({
    ids: z.array(objectId).min(1).max(500),
  }),
});
