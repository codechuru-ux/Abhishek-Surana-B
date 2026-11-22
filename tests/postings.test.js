import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, cdnImage, postingBody } from "./helpers.js";

let ctx;
before(async () => {
  ctx = await startApp();
});
after(async () => {
  await ctx.stop();
});

const create = async (overrides) =>
  (await ctx.api.admin.post("/api/admin/postings", postingBody(overrides))).body.data;

test("only one posting can be current", async () => {
  const a = await create({ place: "Alpha", isCurrent: true, startDate: "2020-01-01" });
  const b = await create({ place: "Beta", isCurrent: true, startDate: "2023-01-01" });
  assert.deepEqual(b.switchedOffCurrent, ["Alpha"]);

  const list = (await ctx.api.admin.get("/api/admin/postings")).body.data;
  assert.deepEqual(
    list.filter((p) => p.isCurrent).map((p) => p.place),
    ["Beta"]
  );

  const updated = (
    await ctx.api.admin.patch(
      `/api/admin/postings/${a._id}`,
      postingBody({ place: "Alpha", isCurrent: true, startDate: "2020-01-01" })
    )
  ).body.data;
  assert.deepEqual(updated.switchedOffCurrent, ["Beta"]);
});

test("validation: dates, current with end date, custom section data", async () => {
  const bad = await ctx.api.admin.post(
    "/api/admin/postings",
    postingBody({ startDate: "2022-01-01", endDate: "2021-01-01" })
  );
  assert.equal(bad.status, 422);
  const current = await ctx.api.admin.post(
    "/api/admin/postings",
    postingBody({ isCurrent: true, endDate: "2021-01-01" })
  );
  assert.equal(current.status, 422);
  const section = await ctx.api.admin.post(
    "/api/admin/postings",
    postingBody({
      customSections: [{ key: "abcd", type: "embed", data: { video: { url: "https://evil.example/v" } } }],
    })
  );
  assert.equal(section.status, 422);
  assert.ok(section.body.errors[0].field.startsWith("customSections.0.data"));
  const badLink = await ctx.api.admin.post(
    "/api/admin/postings",
    postingBody({ links: [{ title: "x link", url: "ftp://example.com" }] })
  );
  assert.equal(badLink.status, 422);
});

test("public page: drafts hidden, related content included, rich text sanitised", async () => {
  const posting = await create({
    place: "Gamma",
    startDate: "2018-01-01",
    overview: "<p>Overview<script>bad()</script></p>",
    customSections: [
      {
        key: "intro",
        type: "richtext",
        title: "Notes",
        data: { body: "<p>ok</p><img src=x onerror=alert(1)>" },
      },
    ],
  });
  const draft = await create({ place: "Hidden", status: "draft" });

  await ctx.api.admin.post("/api/admin/initiatives", {
    posting: posting._id,
    title: "Public initiative",
    published: true,
  });
  await ctx.api.admin.post("/api/admin/initiatives", {
    posting: posting._id,
    title: "Draft initiative",
    published: false,
  });
  await ctx.api.admin.post("/api/admin/gallery/bulk", {
    posting: posting._id,
    items: [{ image: cdnImage("g1"), alt: "one" }, { image: cdnImage("g2") }],
  });
  await ctx.api.admin.post("/api/admin/testimonials", {
    posting: posting._id,
    name: "A Person",
    quote: "Published words",
    status: "published",
  });
  await ctx.api.admin.post("/api/admin/testimonials", {
    posting: posting._id,
    name: "B Person",
    quote: "Draft words",
  });

  const page = (await ctx.api.get(`/api/postings/${posting.slug}`)).body.data;
  assert.equal(page.overview, "<p>Overview</p>");
  assert.ok(!page.customSections[0].data.body.includes("onerror"));
  assert.deepEqual(
    page.initiatives.map((i) => i.title),
    ["Public initiative"]
  );
  assert.equal(page.photos.length, 2);
  assert.deepEqual(
    page.testimonials.map((t) => t.name),
    ["A Person"]
  );
  assert.equal(page.photos[0].migratedFrom, undefined);

  assert.equal((await ctx.api.get(`/api/postings/${draft.slug}`)).status, 404);
  assert.equal((await ctx.api.admin.get(`/api/admin/preview/postings/${draft.slug}`)).status, 200);
  assert.ok(!(await ctx.api.get("/api/postings")).body.data.some((p) => p.place === "Hidden"));

  const initiative = page.initiatives[0];
  const detail = (await ctx.api.get(`/api/postings/${posting.slug}/initiatives/${initiative.slug}`)).body
    .data;
  assert.equal(detail.posting.slug, posting.slug);
  const legacy = (await ctx.api.get(`/api/initiatives/${initiative.slug}`)).body.data;
  assert.equal(legacy.postingSlug, posting.slug);

  const gallery = await ctx.api.get(`/api/gallery?posting=${posting.slug}`);
  assert.equal(gallery.body.data.length, 2);
  assert.ok(gallery.body.filters.some((f) => f.slug === posting.slug));
});

test("reorder and delete rules; removed media is cleaned up", async () => {
  const posting = await create({ place: "Delta" });
  const photos = (
    await ctx.api.admin.post("/api/admin/gallery/bulk", {
      posting: posting._id,
      items: [{ image: cdnImage("d1") }, { image: cdnImage("d2") }],
    })
  ).body.data;
  await ctx.api.admin.patch("/api/admin/gallery/reorder", { ids: [photos[1]._id, photos[0]._id] });
  const page = (await ctx.api.get(`/api/postings/${posting.slug}`)).body.data;
  assert.equal(page.photos[0]._id, photos[1]._id);

  assert.equal(
    (await ctx.api.admin.delete(`/api/admin/postings/${posting._id}`)).status,
    409,
    "posting with photos cannot be deleted"
  );
  await ctx.api.admin.delete(`/api/admin/gallery/${photos[0]._id}`);
  assert.ok(ctx.destroyed.includes("personal-site/posts/d1"));

  const withCover = await create({ place: "Epsilon", coverImage: cdnImage("cover1") });
  await ctx.api.admin.patch(
    `/api/admin/postings/${withCover._id}`,
    postingBody({ place: "Epsilon", coverImage: null })
  );
  assert.ok(ctx.destroyed.includes("personal-site/posts/cover1"));
});
