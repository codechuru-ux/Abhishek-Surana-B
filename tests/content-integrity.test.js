import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, cdnImage, postingBody } from "./helpers.js";

let ctx;
before(async () => {
  ctx = await startApp();
});
after(() => ctx.stop());

const post = async (body) =>
  (await ctx.api.admin.post("/api/admin/blogs", { type: "update", status: "published", ...body })).body.data;

test("update text keeps line breaks and symbols, also when saved again", async () => {
  const content = 'R&D in Churu\n\n3 < 5 and 7 > 2\n"नमस्ते"';
  const saved = await post({ content });
  assert.equal(saved.content, content);
  const again = await ctx.api.admin.patch(`/api/admin/blogs/${saved._id}`, {
    type: "update",
    status: "published",
    content: saved.content,
  });
  assert.equal(again.body.data.content, content);
});

test("article excerpts are readable plain text", async () => {
  const saved = await post({ type: "article", title: "Excerpt", content: "<h2>R&amp;D</h2><p>works</p>" });
  assert.equal(saved.excerpt, "R&D works");
});

test("the pinned post is not repeated on a later feed page", async () => {
  const pinned = await post({ content: "pinned and old", isPinned: true });
  for (let i = 0; i < 4; i++) await post({ content: `newer ${i}` });
  const seen = [];
  let cursor = "";
  do {
    const { data } = (await ctx.api.get(`/api/blogs/feed?limit=2${cursor ? `&cursor=${cursor}` : ""}`)).body;
    if (data.pinned) seen.push(data.pinned._id);
    seen.push(...data.items.map((item) => item._id));
    cursor = data.nextCursor;
  } while (cursor);
  assert.equal(seen.filter((id) => id === pinned._id).length, 1);
});

test("media still used by another document is not deleted from Cloudinary", async () => {
  const image = cdnImage("shared");
  const posting = (await ctx.api.admin.post("/api/admin/postings", postingBody({ coverImage: image }))).body
    .data;
  const photo = (await ctx.api.admin.post("/api/admin/gallery", { posting: posting._id, image })).body.data;

  await ctx.api.admin.delete(`/api/admin/gallery/${photo._id}`);
  assert.ok(!ctx.destroyed.includes(image.public_id));

  await ctx.api.admin.patch(`/api/admin/postings/${posting._id}`, postingBody({ coverImage: null }));
  assert.ok(ctx.destroyed.includes(image.public_id));
});

test("media embedded in article text is not deleted", async () => {
  const image = cdnImage("inline");
  await post({ type: "article", title: "Inline", content: `<p>Photo</p><img src="${image.secure_url}">` });
  const other = await post({ content: "with photo", media: { images: [{ image }] } });
  await ctx.api.admin.delete(`/api/admin/blogs/${other._id}`);
  assert.ok(!ctx.destroyed.includes(image.public_id));
});
