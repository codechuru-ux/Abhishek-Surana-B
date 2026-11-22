import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

let ctx;
let runRedesignMigration;
before(async () => {
  ctx = await startApp();
  ({ runRedesignMigration } = await import("../src/migrations/redesign.js"));
  const db = ctx.mongoose.connection.db;
  const image = {
    public_id: "DM-Churu/x",
    secure_url: "https://res.cloudinary.com/test-cloud/image/upload/x.jpg",
  };

  // Documents shaped exactly like the pre-redesign data.
  await db
    .collection("blogs")
    .insertOne({
      title: "Old story",
      slug: "old-story",
      excerpt: "e",
      content: "c",
      category: "News",
      status: "published",
      publishedAt: null,
      featuredImage: image,
      createdAt: new Date("2025-01-01"),
    });
  await db
    .collection("initiatives")
    .insertOne({
      title: "Old initiative",
      slug: "old-initiative",
      summary: "s",
      category: "c",
      year: "2025",
      coverImage: image,
      problem: "p",
      solution: "s",
      implementation: "i",
      impact: "i",
      published: true,
    });
  await db
    .collection("galleries")
    .insertOne({ title: "Old photo", image, alt: "a", category: "c", published: true });
  await db.collection("journey_postings").insertOne({
    place: "Jaipur",
    slug: "jaipur",
    designation: "Officer",
    summary: "Summary",
    startDate: new Date("2021-01-01"),
    story: "First paragraph.\n\nSecond <paragraph>.",
    metrics: [{ label: "Villages", value: "12" }],
    milestones: [{ period: "2021", title: "Joined", description: "d" }],
    initiatives: [{ title: "Embedded work", summary: "s" }],
    photos: [{ image, caption: "Event" }],
    published: true,
    isSample: false,
  });
  await db
    .collection("journey_postings")
    .insertOne({
      place: "Sample",
      slug: "sample",
      designation: "x",
      summary: "s",
      startDate: new Date(),
      published: true,
      isSample: true,
    });
  await db
    .collection("profiles")
    .insertOne({
      isSingleton: true,
      officerName: "Abhishek Surana",
      biography: "b",
      education: [{ degree: "B.Tech in Electrical Engineering", institution: "IIT Delhi", year: "2014" }],
    });
});
after(async () => {
  await ctx.stop();
});

const snapshot = async () => {
  const db = ctx.mongoose.connection.db;
  const out = {};
  for (const name of ["blogs", "initiatives", "galleries", "journey_postings", "profiles"]) {
    out[name] = await db.collection(name).find().sort({ _id: 1 }).project({ updatedAt: 0 }).toArray();
  }
  return JSON.stringify(out);
};

test("dry run reports changes but writes nothing", async () => {
  const before = await snapshot();
  const report = await runRedesignMigration({ apply: false });
  assert.ok(report.changes.length > 5);
  assert.equal(await snapshot(), before);
});

test("apply maps legacy data into the new fields", async () => {
  const report = await runRedesignMigration({ apply: true });
  assert.ok(report.warnings.some((w) => w.includes("Sample")));

  const db = ctx.mongoose.connection.db;
  const blog = await db.collection("blogs").findOne({ slug: "old-story" });
  assert.equal(blog.type, "article");
  assert.ok(blog.publishedAt);

  const jaipur = await db.collection("journey_postings").findOne({ slug: "jaipur" });
  assert.equal(jaipur.status, "published");
  assert.equal(jaipur.overview, "<p>First paragraph.</p><p>Second &lt;paragraph&gt;.</p>");
  assert.equal(jaipur.highlights[0].value, "12");
  assert.equal(jaipur.workEntries[0].title, "Joined");
  assert.equal(jaipur.story, "First paragraph.\n\nSecond <paragraph>.", "legacy field untouched");

  assert.ok(await db.collection("initiatives").findOne({ title: "Embedded work", posting: jaipur._id }));
  assert.ok(await db.collection("galleries").findOne({ caption: "Event", posting: jaipur._id }));

  const churu = await db.collection("journey_postings").findOne({ slug: "churu" });
  assert.equal(churu.status, "draft");
  assert.equal(churu.startDate, null, "no invented dates");
  assert.deepEqual(
    churu.customSections.map((s) => s.key),
    ["code-churu-programmes", "code-churu-startups"]
  );
  const oldInitiative = await db.collection("initiatives").findOne({ slug: "old-initiative" });
  assert.equal(String(oldInitiative.posting), String(churu._id));

  const sample = await db.collection("journey_postings").findOne({ slug: "sample" });
  assert.equal(sample.status, "draft");

  const settings = await db.collection("profiles").findOne({});
  assert.equal(settings.education[1].institution, "Indian Institute of Technology Delhi");
  assert.equal(settings.biography, "b", "existing fields are never overwritten");
  assert.ok(settings.aboutContent.includes("All India Rank 10"));
});

test("running apply again changes nothing (idempotent)", async () => {
  const before = await snapshot();
  const report = await runRedesignMigration({ apply: true });
  assert.deepEqual(report.changes, []);
  assert.equal(await snapshot(), before);
});
