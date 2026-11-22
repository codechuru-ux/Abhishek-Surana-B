import { z } from "zod";
import { POST_TYPES } from "../models/Blog.js";
import { stripHtml } from "../utils/sanitize.js";
import {
  text,
  optionalText,
  nullableImage,
  imageRef,
  videoEmbed,
  linkCard,
  nullableObjectId,
  optionalHttpUrl,
  booleanish,
  objectId,
} from "./common.js";

const feedImage = z.object({
  image: imageRef,
  alt: optionalText(300),
  caption: optionalText(300),
});

const postBody = z
  .object({
    type: z.enum(POST_TYPES).default("article"),
    title: optionalText(200),
    excerpt: optionalText(500),
    content: z.string().max(100000).optional().default(""),
    featuredImage: nullableImage,
    media: z
      .object({
        images: z.array(feedImage).max(4, "An update can have up to 4 photos").optional().default([]),
        video: videoEmbed.nullable().optional().default(null),
        link: linkCard.nullable().optional().default(null),
      })
      .optional()
      .default({}),
    posting: nullableObjectId.optional().default(null),
    category: optionalText(60),
    tags: z.array(text(40)).max(20).optional().default([]),
    status: z.enum(["draft", "published"]).default("draft"),
    featured: booleanish.optional().default(false),
    isPinned: booleanish.optional().default(false),
    allowComments: booleanish.optional().default(true),
    allowReactions: booleanish.optional().default(true),
    seo: z
      .object({
        metaTitle: optionalText(120),
        metaDescription: optionalText(300),
        ogImage: optionalHttpUrl,
      })
      .optional()
      .default({}),
  })
  .superRefine((post, ctx) => {
    const plain = stripHtml(post.content);

    if (post.type === "article") {
      if (post.title.length < 3) {
        ctx.addIssue({
          code: "custom",
          path: ["title"],
          message: "An article needs a title (at least 3 characters)",
        });
      }
      if (!plain) {
        ctx.addIssue({ code: "custom", path: ["content"], message: "Write the article text" });
      }
      return;
    }

    const media = post.media || {};
    if (!plain && !media.images?.length && !media.video && !media.link) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: "Write something or add a photo, video or link",
      });
    }
    if (plain.length > 3000) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: "Updates are short — keep it under 3,000 characters or write an article",
      });
    }
  });

/* The editor always sends the whole post, so create and update share a shape. */
export const savePostSchema = z.object({ body: postBody });

export const toggleSchema = (field) => z.object({ body: z.object({ [field]: booleanish }) });

export const feedQuerySchema = z.object({
  query: z.object({
    type: z.enum(["all", "update", "article"]).optional().default("all"),
    cursor: z.string().max(200).optional(),
    limit: z.coerce.number().int().min(1).max(30).optional().default(10),
    posting: objectId.optional(),
    visitorId: z.string().min(5).max(100).optional(),
  }),
});
