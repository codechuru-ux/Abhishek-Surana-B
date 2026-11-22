import { z } from "zod";
import { POSTING_ACCENTS, POSTING_SECTIONS, WORK_KINDS } from "../models/Posting.js";
import { extractYoutubeId, extractVimeoId } from "../utils/embed.js";
import {
  text,
  optionalText,
  optionalDate,
  slugField,
  imageRef,
  nullableImage,
  mediaRef,
  httpUrl,
  optionalHttpUrl,
  videoEmbed,
} from "./common.js";

const SECTION_KEY = new RegExp(`^(?:${POSTING_SECTIONS.join("|")}|custom:[a-z0-9-]{4,40})$`);
const CUSTOM_KEY = /^[a-z0-9-]{4,40}$/;

const highlight = z.object({
  label: text(60).min(1, "Highlight label is required"),
  value: text(40).min(1, "Highlight value is required"),
});

const workEntry = z.object({
  kind: z.enum(WORK_KINDS).default("timeline"),
  title: text(160).min(1, "Title is required"),
  period: optionalText(60),
  body: optionalText(4000),
});

const video = z
  .object({
    source: z.enum(["upload", "youtube", "vimeo"]),
    title: text(160).min(2, "Video title is required"),
    description: optionalText(400),
    youtubeId: z.string().max(300).optional().default("").transform(extractYoutubeId),
    vimeoId: z.string().max(300).optional().default("").transform(extractVimeoId),
    video: mediaRef("video").nullable().optional().default(null),
    duration: z
      .number()
      .min(0)
      .max(60 * 60 * 6)
      .optional()
      .default(0),
    thumbnail: nullableImage,
  })
  .superRefine((item, ctx) => {
    if (item.source === "youtube" && !item.youtubeId) {
      ctx.addIssue({ code: "custom", path: ["youtubeId"], message: "Paste a valid YouTube link" });
    }
    if (item.source === "vimeo" && !item.vimeoId) {
      ctx.addIssue({ code: "custom", path: ["vimeoId"], message: "Paste a valid Vimeo link" });
    }
    if (item.source === "upload" && !item.video) {
      ctx.addIssue({ code: "custom", path: ["video"], message: "Upload the video file" });
    }
  })
  .transform((item) => ({
    ...item,
    youtubeId: item.source === "youtube" ? item.youtubeId : "",
    vimeoId: item.source === "vimeo" ? item.vimeoId : "",
    video: item.source === "upload" ? item.video : null,
  }));

const link = z.object({
  kind: z.enum(["news", "link"]).default("news"),
  title: text(200).min(2, "Link title is required"),
  url: httpUrl,
  source: optionalText(100),
  date: optionalDate.optional().default(null),
  description: optionalText(400),
});

const document = z.object({
  title: text(200).min(2, "Document title is required"),
  description: optionalText(400),
  date: optionalDate.optional().default(null),
  file: mediaRef("raw"),
});

const person = z.object({
  name: text(100).min(1),
  role: optionalText(100),
  image: nullableImage,
});

const card = z.object({
  title: text(160).min(1, "Card title is required"),
  subtitle: optionalText(200),
  body: optionalText(1500),
  meta: optionalText(100),
  image: nullableImage,
  people: z.array(person).max(12).optional().default([]),
});

const customData = {
  richtext: z.object({ body: z.string().max(60000).min(1, "Write the section text") }),
  imageText: z.object({
    body: z.string().max(20000).optional().default(""),
    image: imageRef,
    imagePosition: z.enum(["left", "right"]).default("left"),
    caption: optionalText(300),
  }),
  quote: z.object({
    quote: text(1200).min(2, "Write the quote"),
    attribution: optionalText(160),
  }),
  embed: z.object({ video: videoEmbed, caption: optionalText(300) }),
  cards: z.object({
    intro: optionalText(1500),
    items: z.array(card).min(1, "Add at least one card").max(60),
  }),
};

const customSection = z
  .object({
    key: z.string().regex(CUSTOM_KEY, "Invalid section key"),
    type: z.enum(Object.keys(customData)),
    title: optionalText(160),
    data: z.record(z.unknown()).default({}),
  })
  .transform((section, ctx) => {
    const parsed = customData[section.type].safeParse(section.data);
    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => ctx.addIssue({ ...issue, path: ["data", ...issue.path] }));
      return z.NEVER;
    }
    return { ...section, data: parsed.data };
  });

const postingBody = z
  .object({
    place: text(80).min(2, "Place is required"),
    slug: slugField.optional(),
    designation: text(160).min(2, "Designation is required"),
    department: optionalText(160),
    region: optionalText(120),
    startDate: optionalDate.optional().default(null),
    endDate: optionalDate.optional().default(null),
    isCurrent: z.boolean().optional().default(false),
    tagline: optionalText(180),
    summary: optionalText(600),
    overview: z.string().max(60000).optional().default(""),
    accent: z.enum(POSTING_ACCENTS).optional(),
    coverImage: nullableImage,
    coverCredit: optionalText(200),
    highlights: z.array(highlight).max(12).optional().default([]),
    workEntries: z.array(workEntry).max(60).optional().default([]),
    videos: z.array(video).max(40).optional().default([]),
    links: z.array(link).max(100).optional().default([]),
    documents: z.array(document).max(60).optional().default([]),
    customSections: z.array(customSection).max(20).optional().default([]),
    sectionOrder: z.array(z.string().regex(SECTION_KEY)).max(40).optional().default([]),
    hiddenSections: z.array(z.string().regex(SECTION_KEY)).max(40).optional().default([]),
    status: z.enum(["draft", "published"]).default("draft"),
    order: z.number().int().min(-1000).max(1000).optional().default(0),
    seo: z
      .object({
        metaTitle: optionalText(120),
        metaDescription: optionalText(300),
        ogImage: optionalHttpUrl,
      })
      .optional()
      .default({}),
  })
  .superRefine((body, ctx) => {
    if (body.isCurrent && body.endDate) {
      ctx.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "A current posting cannot have an end date",
      });
    }
    if (body.startDate && body.endDate && body.endDate < body.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after start date" });
    }
    const keys = body.customSections.map((section) => section.key);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: "custom", path: ["customSections"], message: "Two custom sections share a key" });
    }
  });

/*
 * The editor always sends the whole document. Legacy fields (photos,
 * metrics, milestones, embedded initiatives) are not accepted and are
 * therefore never overwritten.
 */
export const savePostingSchema = z.object({ body: postingBody });
