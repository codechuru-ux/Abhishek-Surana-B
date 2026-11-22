/*
 * Redesign migration (additive, idempotent). See docs/HANDOFF.md in the
 * frontend repo. Nothing is deleted; existing fields are only copied into
 * the new fields when those are still empty.
 */
import { Blog } from "../models/Blog.js";
import { Posting } from "../models/Posting.js";
import { Initiative } from "../models/Initiative.js";
import { Gallery } from "../models/Gallery.js";
import { Testimonial } from "../models/Testimonial.js";
import { Profile } from "../models/Profile.js";
import { Admin } from "../models/Admin.js";
import { Comment } from "../models/Comment.js";
import { Reaction } from "../models/Reaction.js";
import { uniqueSlug } from "../utils/slugify.js";
import { plainTextToHtml } from "../utils/sanitize.js";
import {
  LEGACY_ABOUT,
  LEGACY_EDUCATION,
  CODE_CHURU_SECTIONS,
  PROFILE_IMAGES,
  SERVICE_DEFAULTS,
} from "./legacy-content.js";

const isEmpty = (value) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length);

/* Existing duplicates that would make a unique index fail. Empty blog/initiative slugs are filled below. */
async function findUniqueConflicts() {
  const filledSlug = { slug: { $type: "string", $ne: "" } };
  const rules = [
    [Blog, { slug: "$slug" }, filledSlug],
    [Initiative, { slug: "$slug" }, filledSlug],
    [Posting, { slug: "$slug" }, {}],
    [Admin, { email: "$email" }, {}],
    [Profile, { isSingleton: "$isSingleton" }, {}],
    [Reaction, { blog: "$blog", visitorId: "$visitorId" }, {}],
  ];
  const conflicts = [];
  for (const [Model, key, filter] of rules) {
    const groups = await Model.collection
      .aggregate([
        { $match: filter },
        { $group: { _id: key, n: { $sum: 1 } } },
        { $match: { n: { $gt: 1 } } },
      ])
      .toArray();
    if (groups.length) {
      conflicts.push(
        `${Model.modelName}: ${groups.length} duplicate value(s) of ${Object.keys(key).join(" + ")}`
      );
    }
  }
  return conflicts;
}

export async function runRedesignMigration({ apply = false } = {}) {
  const report = { apply, changes: [], warnings: [], unmapped: [] };
  const change = (message) => report.changes.push(message);

  const conflicts = await findUniqueConflicts();
  if (apply && conflicts.length) {
    throw new Error(`Nothing was changed. Resolve these duplicates first: ${conflicts.join("; ")}`);
  }
  conflicts.forEach((conflict) => report.warnings.push(`BLOCKS APPLY: ${conflict}`));

  const write = async (fn) => {
    if (apply) await fn();
  };

  /* ---------------- Blog posts ---------------- */
  const blogs = await Blog.find().lean();
  for (const blog of blogs) {
    const set = {};
    if (!blog.type) set.type = "article";
    if (!blog.slug) set.slug = await uniqueSlug(Blog, blog.title, { fallback: "article" });
    if (blog.status === "published" && !blog.publishedAt) set.publishedAt = blog.createdAt || new Date();
    for (const [field, value] of [
      ["isPinned", false],
      ["allowComments", true],
      ["allowReactions", true],
    ]) {
      if (blog[field] === undefined) set[field] = value;
    }
    if (Object.keys(set).length) {
      change(`Blog "${blog.title || blog.slug}": set ${Object.keys(set).join(", ")}`);
      await write(() => Blog.updateOne({ _id: blog._id }, { $set: set }));
    }
    if (!blog.posting)
      report.unmapped.push(
        `Blog "${blog.title || blog.slug}" is not tagged to a posting (tag it in the admin if it belongs to one)`
      );
  }

  /* ---------------- Churu posting ---------------- */
  let churu = await Posting.findOne({ $or: [{ slug: "churu" }, { place: /^churu$/i }] }).lean();
  if (!churu) {
    const anyCurrent = await Posting.exists({ isCurrent: true });
    const doc = {
      place: "Churu",
      slug: (await Posting.exists({ slug: "churu" })) ? await uniqueSlug(Posting, "churu") : "churu",
      designation: LEGACY_ABOUT.designation,
      isCurrent: !anyCurrent,
      status: "draft",
      published: false,
    };
    change(
      `Create Churu posting as draft (slug "${doc.slug}", current: ${doc.isCurrent}). Add dates and publish it from the admin.`
    );
    if (apply) churu = (await Posting.create(doc)).toObject();
    else churu = { _id: "(new churu posting)", ...doc, customSections: [] };
  }

  /* ---------------- Postings ---------------- */
  const postings = await Posting.find().lean();
  for (const posting of postings) {
    const set = {};
    const label = `Posting "${posting.place}"`;

    if (!posting.status) set.status = posting.published ? "published" : "draft";
    if (isEmpty(posting.highlights) && !isEmpty(posting.metrics)) set.highlights = posting.metrics;
    if (isEmpty(posting.workEntries) && !isEmpty(posting.milestones)) {
      set.workEntries = posting.milestones.map((m) => ({
        kind: "timeline",
        title: m.title,
        period: m.period || "",
        body: m.description || "",
      }));
    }
    if (isEmpty(posting.overview) && posting.story) set.overview = plainTextToHtml(posting.story);
    if (posting.isSample && (posting.published || posting.status === "published")) {
      set.status = "draft";
      set.published = false;
      report.warnings.push(
        `${label} is unreviewed sample content: set to draft so approximate facts are not public`
      );
    }
    if (Object.keys(set).length) {
      change(`${label}: set ${Object.keys(set).join(", ")}`);
      await write(() => Posting.updateOne({ _id: posting._id }, { $set: set }));
    }

    const isPublished =
      (set.status || posting.status || (posting.published ? "published" : "draft")) === "published";

    for (const [index, item] of (posting.initiatives || []).entries()) {
      const key = `posting:${posting._id}:initiative:${index}`;
      if (await Initiative.exists({ migratedFrom: key })) continue;
      change(`${label}: embedded initiative "${item.title}" becomes an initiative page`);
      await write(async () =>
        Initiative.create({
          title: item.title,
          slug: await uniqueSlug(Initiative, item.title, { fallback: "initiative" }),
          posting: posting._id,
          summary: item.summary || "",
          impact: item.impact || "",
          category: item.category || "",
          coverImage: item.image || null,
          order: index,
          published: isPublished,
          migratedFrom: key,
        })
      );
    }

    for (const id of posting.linkedInitiatives || []) {
      const linked = await Initiative.findById(id).select("title posting").lean();
      if (linked && !linked.posting) {
        change(`Initiative "${linked.title}": linked to ${label}`);
        await write(() => Initiative.updateOne({ _id: id }, { $set: { posting: posting._id } }));
      }
    }

    for (const [index, photo] of (posting.photos || []).entries()) {
      const key = `posting:${posting._id}:photo:${index}`;
      if (await Gallery.exists({ migratedFrom: key })) continue;
      change(`${label}: photo ${index + 1} copied to the gallery`);
      await write(() =>
        Gallery.create({
          image: photo.image,
          caption: photo.caption || "",
          alt: photo.caption || `${posting.place}`,
          posting: posting._id,
          order: index,
          published: true,
          migratedFrom: key,
        })
      );
    }
  }

  /* ---------------- Everything else belongs to Churu ---------------- */
  for (const [Model, name, title] of [
    [Initiative, "initiative", "title"],
    [Gallery, "gallery item", "title"],
  ]) {
    const orphans = await Model.find({ posting: null }).select(`${title} slug`).lean();
    for (const item of orphans) {
      change(`${name} "${item[title] || item._id}": linked to Churu`);
    }
    if (orphans.length)
      await write(() => Model.updateMany({ posting: null }, { $set: { posting: churu._id } }));
  }

  const initiativesWithoutSlug = await Initiative.find({ $or: [{ slug: null }, { slug: "" }] }).lean();
  for (const item of initiativesWithoutSlug) {
    change(`Initiative "${item.title}": slug added`);
    await write(async () =>
      Initiative.updateOne({ _id: item._id }, { $set: { slug: await uniqueSlug(Initiative, item.title) } })
    );
  }

  /* Code Churu programmes and startups (hardcoded on the old home page). */
  const existingKeys = new Set((churu.customSections || []).map((section) => section.key));
  const missing = CODE_CHURU_SECTIONS.filter((section) => !existingKeys.has(section.key));
  if (missing.length) {
    change(`Churu posting: add custom sections ${missing.map((s) => `"${s.title}"`).join(", ")}`);
    await write(() =>
      Posting.updateOne({ _id: churu._id }, { $push: { customSections: { $each: missing } } })
    );
  }

  /* ---------------- Site settings ---------------- */
  const settings = await Profile.findOne({ isSingleton: true }).lean();
  const set = {};
  const current = settings || {};

  if (isEmpty(current.aboutContent)) set.aboutContent = LEGACY_ABOUT.aboutContent;
  if (
    isEmpty(current.education) ||
    JSON.stringify(stripIds(current.education)) === JSON.stringify(SERVICE_DEFAULTS.education)
  ) {
    set.education = LEGACY_EDUCATION;
  }
  if (isEmpty(current.designation) || current.designation === SERVICE_DEFAULTS.designation)
    set.designation = LEGACY_ABOUT.designation;
  if (isEmpty(current.cadre) || current.cadre === SERVICE_DEFAULTS.cadre) set.cadre = LEGACY_ABOUT.cadre;
  if (isEmpty(current.batch)) set.batch = LEGACY_ABOUT.batch;
  if (isEmpty(current.displayName)) set.displayName = "Abhishek Surana, IAS";
  if (isEmpty(current.portrait)) set.portrait = PROFILE_IMAGES.portrait;
  if (isEmpty(current.aboutPortrait)) set.aboutPortrait = PROFILE_IMAGES.about;
  for (const field of ["leadershipStatement", "vision", "biography"]) {
    if (current[field] && current[field] === SERVICE_DEFAULTS[field]) {
      report.warnings.push(
        `Settings: "${field}" holds the old auto-generated default text. It is no longer shown anywhere.`
      );
    }
  }

  if (Object.keys(set).length) {
    change(`Site settings: set ${Object.keys(set).join(", ")}`);
    await write(() =>
      Profile.updateOne(
        { isSingleton: true },
        { $set: set, $setOnInsert: { isSingleton: true } },
        { upsert: true, setDefaultsOnInsert: true }
      )
    );
  }

  report.unmapped.push(
    "Homepage document (hero, leadership, impact stats) is kept in the database but no longer shown. Its stats were auto-generated and are not verified.",
    "Placeholder testimonials from the old code were not migrated (see docs/legacy-content.md)."
  );

  /* New indexes (autoIndex is off in production). Creating indexes never drops data. */
  await write(() =>
    Promise.all(
      [Blog, Posting, Initiative, Gallery, Testimonial, Profile, Admin, Comment, Reaction].map((Model) =>
        Model.createIndexes()
      )
    )
  );

  return report;
}

function stripIds(list = []) {
  return list.map(({ degree, institution, year }) => ({ degree, institution, year }));
}
