/*
 * LOCAL DEVELOPMENT SAMPLE DATA ONLY.
 *
 *   npm run seed:dev
 *
 * Everything created here is marked as sample (`isSample`, "Sample" in the
 * text) and uses neutral placeholder places and images. It refuses to run
 * in production or against any non-local database, and it wipes only the
 * local database it is pointed at.
 */
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { Admin } from "../models/Admin.js";
import { Blog } from "../models/Blog.js";
import { Posting } from "../models/Posting.js";
import { Initiative } from "../models/Initiative.js";
import { Gallery } from "../models/Gallery.js";
import { Testimonial } from "../models/Testimonial.js";
import { Profile } from "../models/Profile.js";
import { Comment } from "../models/Comment.js";
import { Reaction } from "../models/Reaction.js";
import { runRedesignMigration } from "../migrations/redesign.js";

const host = new URL(env.MONGODB_URI.replace(/^mongodb(\+srv)?:/, "http:")).hostname;

if (env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(host)) {
  console.error("seed:dev runs only against a local database outside production. Nothing was changed.");
  process.exit(1);
}

const img = (n) => ({
  public_id: `static:/images/sample/sample-${n}.webp`,
  secure_url: `/images/sample/sample-${n}.webp`,
  width: 1200,
  height: 800,
});
const days = (n) => new Date(Date.now() - n * 86400000);

await mongoose.connect(env.MONGODB_URI);

for (const Model of [Admin, Blog, Posting, Initiative, Gallery, Testimonial, Profile, Comment, Reaction]) {
  await Model.deleteMany({});
}

await Admin.create({
  name: "Local Admin",
  email: process.env.DEV_ADMIN_EMAIL || "admin@example.com",
  password: process.env.DEV_ADMIN_PASSWORD || "local-dev-password",
});

await Profile.create({
  isSingleton: true,
  designation: "Sample designation",
  shortBio: "Sample short bio. Replace this from Admin → Site settings.",
  commentsEnabled: true,
  reactionsEnabled: true,
});

const rich = await Posting.create({
  place: "Sample District",
  slug: "sample-district",
  designation: "Sample designation (rich posting)",
  department: "Sample department",
  startDate: new Date("2024-01-01"),
  isCurrent: true,
  summary: "Sample summary of a posting with every kind of content.",
  overview:
    "<p>Sample overview text. This posting has content in every section so the full layout can be checked.</p><p>नमूना पाठ: यह हिंदी और English मिश्रित पाठ की जाँच के लिए है।</p>",
  coverImage: img(1),
  highlights: [
    { label: "Sample highlight", value: "12" },
    { label: "Another sample", value: "3" },
    { label: "नमूना", value: "45" },
  ],
  workEntries: [
    { kind: "role", title: "Sample role", body: "Sample description of the role." },
    { kind: "responsibility", title: "Sample responsibility", body: "Sample description." },
    { kind: "timeline", title: "Sample milestone", period: "2024", body: "Sample milestone description." },
    { kind: "reflection", title: "Sample reflection", body: "Sample reflection text." },
  ],
  videos: [{ source: "youtube", title: "Sample video", youtubeId: "aqz-KE-bpKQ" }],
  links: [
    {
      kind: "news",
      title: "Sample news link",
      url: "https://example.com/sample-news",
      source: "Example News",
      date: days(40),
    },
  ],
  customSections: [
    {
      key: "sample-quote",
      type: "quote",
      title: "",
      data: { quote: "Sample quote text for a callout section.", attribution: "Sample attribution" },
    },
    {
      key: "sample-text",
      type: "imageText",
      title: "Sample image and text",
      data: {
        body: "<p>Sample text beside an image.</p>",
        image: img(4),
        imagePosition: "right",
        caption: "Sample caption",
      },
    },
  ],
  status: "published",
  published: true,
  isSample: true,
});

const sparse = await Posting.create({
  place: "Sample Town",
  slug: "sample-town",
  designation: "Sample designation (text-only posting)",
  startDate: new Date("2021-06-01"),
  endDate: new Date("2023-12-31"),
  summary: "Sample summary of a posting that has only text.",
  overview:
    "<p>Sample overview. This posting has no photos, videos or initiatives, to check that a text-only page still looks complete.</p>",
  status: "published",
  published: true,
  isSample: true,
});

await Initiative.create([
  {
    title: "Sample initiative one",
    slug: "sample-initiative-one",
    posting: rich._id,
    summary: "Sample initiative summary.",
    content: "<p>Sample initiative body.</p>",
    coverImage: img(2),
    year: "2024",
    published: true,
    order: 0,
  },
  {
    title: "Sample initiative two",
    slug: "sample-initiative-two",
    posting: rich._id,
    summary: "Sample initiative summary.",
    published: true,
    order: 1,
  },
]);

await Gallery.create(
  [1, 2, 3, 5, 6].map((n, i) => ({
    image: img(n),
    alt: `Sample photo ${n}`,
    caption: `Sample caption ${n}`,
    posting: rich._id,
    album: i < 3 ? "Sample album" : "",
    order: i,
  }))
);

await Testimonial.create({
  posting: rich._id,
  name: "Sample Person",
  role: "Sample role",
  quote: "Sample testimonial text.",
  status: "published",
});

await Blog.create([
  {
    type: "update",
    slug: "sample-update-hindi",
    content: "नमूना अपडेट: यह हिंदी में लिखा गया एक छोटा अपडेट है, with some English words mixed in.",
    status: "published",
    publishedAt: days(1),
    isPinned: true,
    posting: rich._id,
    isSample: true,
  },
  {
    type: "update",
    slug: "sample-update-photos",
    content: "Sample update with photos.",
    media: {
      images: [
        { image: img(3), alt: "Sample photo 3" },
        { image: img(5), alt: "Sample photo 5" },
        { image: img(6), alt: "Sample photo 6" },
      ],
    },
    status: "published",
    publishedAt: days(2),
    isSample: true,
  },
  {
    type: "update",
    slug: "sample-update-link",
    content: "Sample update with a link card.",
    media: {
      link: {
        url: "https://example.com",
        title: "Sample link title",
        description: "Sample link description.",
        siteName: "example.com",
      },
    },
    status: "published",
    publishedAt: days(3),
    isSample: true,
  },
  {
    type: "article",
    title: "Sample article: notes from the field",
    slug: "sample-article",
    excerpt: "Sample excerpt for a long-form article.",
    content:
      "<p>Sample article body.</p><h2>Sample heading</h2><p>More sample text. नमूना पाठ।</p><blockquote>Sample quotation.</blockquote>",
    featuredImage: img(4),
    status: "published",
    publishedAt: days(5),
    featured: true,
    posting: sparse._id,
    readingTimeMinutes: 2,
    isSample: true,
  },
  {
    type: "update",
    slug: "sample-draft",
    content: "Sample draft update (not public).",
    status: "draft",
    isSample: true,
  },
]);

// Fill settings from the archived About content, exactly as the migration does in production.
await runRedesignMigration({ apply: true });
// The migration unpublishes sample postings (right for production); locally they should stay visible.
await Posting.updateMany({ isSample: true }, { $set: { status: "published", published: true } });

console.log("Sample data created. Admin login:", process.env.DEV_ADMIN_EMAIL || "admin@example.com");
await mongoose.disconnect();
