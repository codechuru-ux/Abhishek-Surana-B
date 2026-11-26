import { z } from "zod";
import { text, optionalText, optionalHttpUrl, nullableImage, booleanish } from "./common.js";
import { UPLOAD_FOLDERS } from "../services/media.service.js";

export const updateSiteSchema = z.object({
  body: z
    .object({
      officerName: text(100).min(2),
      displayName: text(120).min(2),
      designation: optionalText(160),
      location: optionalText(120),
      cadre: optionalText(120),
      batch: optionalText(20),
      portrait: nullableImage,
      aboutPortrait: nullableImage,
      shortBio: optionalText(400),
      aboutContent: z.string().max(60000).optional().default(""),
      education: z
        .array(z.object({ degree: text(160).min(1), institution: optionalText(200), year: optionalText(40) }))
        .max(12)
        .optional()
        .default([]),
      awards: z
        .array(
          z.object({
            title: text(160).min(1),
            year: optionalText(20),
            givenBy: optionalText(160),
            note: optionalText(400),
          })
        )
        .max(20)
        .optional()
        .default([]),
      socialLinks: z
        .object({
          twitter: optionalHttpUrl,
          linkedin: optionalHttpUrl,
          instagram: optionalHttpUrl,
          facebook: optionalHttpUrl,
          youtube: optionalHttpUrl,
          website: optionalHttpUrl,
        })
        .optional()
        .default({}),
      footerNote: text(400).min(10, "The footer note is required"),
      officialServicesLink: z
        .object({ label: optionalText(80), url: optionalHttpUrl })
        .optional()
        .default({}),
      defaultSeoImage: nullableImage,
      commentsEnabled: booleanish.optional().default(true),
      reactionsEnabled: booleanish.optional().default(true),
    })
    .strip(),
});

export const uploadSignatureSchema = z.object({
  body: z.object({
    resourceType: z.enum(["image", "video", "raw"]),
    folder: z.enum(UPLOAD_FOLDERS),
  }),
});
