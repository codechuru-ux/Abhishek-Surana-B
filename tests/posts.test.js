import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp, cdnImage } from "./helpers.js";

let ctx;
before(async () => {
  ctx = await startApp();
});
after(async () => {
  await ctx.stop();
});

const update = (overrides = {}) => ({
  type: "update",
  content: "A short update",
  status: "published",
  ...overrides,
});
const article = (overrides = {}) => ({
  type: "article",
  title: "An article title",
  content: "<p>Body text</p>",
  status: "published",
  ...overrides,
});

test("admin routes reject missing or invalid tokens", async () => {
  for (const url of [
    "/api/admin/blogs",
    "/api/admin/postings",
    "/api/admin/site",
    "/api/admin/dashboard",
    "/api/admin/testimonials",
  ]) {
    assert.equal((await ctx.api.get(url)).status, 401, url);
  }
  const res = await ctx.api.get("/api/admin/blogs").set("Authorization", "Bearer not-a-token");
  assert.equal(res.status, 401);
  assert.equal((await ctx.api.post("/api/admin/blogs", update())).status, 401);
  assert.equal(
    (await ctx.api.post("/api/admin/uploads/signature", { resourceType: "image", folder: "posts" })).status,
    401
  );
});

test("login failures give one generic message", async () => {
  const wrongPassword = await ctx.api.post("/api/auth/login", {
    email: "admin@test.local",
    password: "wrong-password",
  });
  const unknownUser = await ctx.api.post("/api/auth/login", {
    email: "nobody@test.local",
    password: "wrong-password",
  });
  assert.equal(wrongPassword.status, 401);
  assert.equal(wrongPassword.body.message, unknownUser.body.message);
});

test("updates need text or media; articles need a title", async () => {
  const empty = await ctx.api.admin.post("/api/admin/blogs", update({ content: "" }));
  assert.equal(empty.status, 422);
  assert.equal(empty.body.errors[0].field, "content");

  const untitled = await ctx.api.admin.post("/api/admin/blogs", article({ title: "" }));
  assert.equal(untitled.status, 422);
  assert.ok(untitled.body.errors.some((e) => e.field === "title"));

  const photoOnly = await ctx.api.admin.post(
    "/api/admin/blogs",
    update({ content: "", media: { images: [{ image: cdnImage("a") }] } })
  );
  assert.equal(photoOnly.status, 201);
});

test("media must come from our own Cloudinary account; embeds only YouTube/Vimeo; links only http(s)", async () => {
  const foreign = await ctx.api.admin.post(
    "/api/admin/blogs",
    update({ media: { images: [{ image: { public_id: "x", secure_url: "https://evil.example/x.jpg" } }] } })
  );
  assert.equal(foreign.status, 422);

  const badVideo = await ctx.api.admin.post(
    "/api/admin/blogs",
    update({ media: { video: { url: "https://dailymotion.com/video/x1" } } })
  );
  assert.equal(badVideo.status, 422);

  const jsLink = await ctx.api.admin.post(
    "/api/admin/blogs",
    update({ media: { link: { url: "javascript:alert(1)", title: "x" } } })
  );
  assert.equal(jsLink.status, 422);

  const vimeo = await ctx.api.admin.post(
    "/api/admin/blogs",
    update({ media: { video: { url: "https://vimeo.com/76979871" } } })
  );
  assert.equal(vimeo.status, 201);
  assert.deepEqual(
    [vimeo.body.data.media.video.provider, vimeo.body.data.media.video.videoId],
    ["vimeo", "76979871"]
  );
});

test("article HTML is sanitised and update text is stored as plain text", async () => {
  const res = await ctx.api.admin.post(
    "/api/admin/blogs",
    article({
      title: "Sanitised",
      content:
        '<p onclick="x()">Hi<script>alert(1)</script></p><a href="javascript:alert(1)">bad</a><iframe src="https://evil.example/embed"></iframe><iframe src="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ"></iframe><img src="https://evil.example/a.png"><a href="https://example.com">ok</a>',
    })
  );
  assert.equal(res.status, 201);
  const html = res.body.data.content;
  assert.ok(!/script|onclick|javascript:|evil\.example/.test(html), html);
  assert.ok(html.includes("youtube-nocookie.com/embed/aqz-KE-bpKQ"));
  assert.ok(html.includes('rel="noopener noreferrer"'));

  const plain = await ctx.api.admin.post("/api/admin/blogs", update({ content: "<b>bold</b> text" }));
  assert.equal(plain.body.data.content, "bold text");
});

test("Hindi titles still get a usable slug", async () => {
  const res = await ctx.api.admin.post("/api/admin/blogs", article({ title: "जल संरक्षण पर विचार" }));
  assert.equal(res.status, 201);
  assert.match(res.body.data.slug, /^article-[a-z0-9]+$/);
  assert.equal((await ctx.api.get(`/api/blogs/${res.body.data.slug}`)).status, 200);
});

test("feed: filters, drafts hidden, pinned first, cursor pagination", async () => {
  await ctx.mongoose.connection.db.collection("blogs").deleteMany({});
  for (let i = 0; i < 5; i++)
    await ctx.api.admin.post("/api/admin/blogs", update({ content: `update ${i}` }));
  await ctx.api.admin.post("/api/admin/blogs", article({ title: "Long read" }));
  await ctx.api.admin.post("/api/admin/blogs", update({ content: "secret draft", status: "draft" }));
  const pinned = await ctx.api.admin.post(
    "/api/admin/blogs",
    update({ content: "pinned one", isPinned: true })
  );

  const first = await ctx.api.get("/api/blogs/feed?limit=3");
  assert.equal(first.status, 200);
  assert.equal(first.body.data.pinned._id, pinned.body.data._id);
  assert.equal(first.body.data.items.length, 3);
  assert.ok(first.body.data.nextCursor);

  const seen = new Set(first.body.data.items.map((i) => i._id));
  let cursor = first.body.data.nextCursor;
  while (cursor) {
    const page = await ctx.api.get(`/api/blogs/feed?limit=3&cursor=${cursor}`);
    page.body.data.items.forEach((item) => {
      assert.ok(!seen.has(item._id));
      seen.add(item._id);
    });
    cursor = page.body.data.nextCursor;
  }
  assert.equal(seen.size, 6, "5 updates + 1 article, no draft, pinned shown separately");

  const articles = await ctx.api.get("/api/blogs/feed?type=article");
  assert.deepEqual(
    articles.body.data.items.map((i) => i.type),
    ["article"]
  );
  assert.equal(articles.body.data.items[0].content, undefined, "feed shows article previews only");

  const allText = JSON.stringify((await ctx.api.get("/api/blogs/feed?limit=30")).body);
  assert.ok(!allText.includes("secret draft"));

  const second = await ctx.api.admin.post("/api/admin/blogs", update({ content: "new pin", isPinned: true }));
  const feed = await ctx.api.get("/api/blogs/feed");
  assert.equal(feed.body.data.pinned._id, second.body.data._id, "only one post stays pinned");
});

test("comments stay hidden until approved; switches close comments and reactions", async () => {
  const post = (await ctx.api.admin.post("/api/admin/blogs", update({ content: "discuss" }))).body.data;
  const visitorId = "visitor-12345";

  const created = await ctx.api.post(`/api/blogs/${post._id}/comments`, {
    visitorId,
    name: "Reader",
    content: "Nice work",
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.data.status, "pending");
  assert.equal((await ctx.api.get(`/api/blogs/${post._id}/comments`)).body.data.length, 0);

  await ctx.api.admin.patch(`/api/admin/comments/${created.body.data._id}/status`, { status: "approved" });
  assert.equal((await ctx.api.get(`/api/blogs/${post._id}/comments`)).body.data.length, 1);
  assert.equal((await ctx.api.get(`/api/blogs/${post.slug}`)).body.data.commentCount, 1);

  const reacted = await ctx.api.post(`/api/blogs/${post._id}/reactions`, {
    visitorId,
    reactionType: "insightful",
  });
  assert.equal(reacted.body.data.counts.insightful, 1);

  await ctx.api.admin.patch(`/api/admin/blogs/${post._id}`, {
    ...update({ content: "discuss" }),
    allowComments: false,
    allowReactions: false,
  });
  assert.equal(
    (await ctx.api.post(`/api/blogs/${post._id}/comments`, { visitorId, name: "Reader", content: "Again" }))
      .status,
    403
  );
  assert.equal(
    (await ctx.api.post(`/api/blogs/${post._id}/reactions`, { visitorId, reactionType: "like" })).status,
    403
  );

  const other = (await ctx.api.admin.post("/api/admin/blogs", update({ content: "global switch" }))).body
    .data;
  const settings = (await ctx.api.admin.get("/api/admin/site")).body.data;
  await ctx.api.admin.patch("/api/admin/site", { ...settings, commentsEnabled: false });
  assert.equal(
    (await ctx.api.post(`/api/blogs/${other._id}/comments`, { visitorId, name: "Reader", content: "Closed" }))
      .status,
    403
  );
  await ctx.api.admin.patch("/api/admin/site", { ...settings, commentsEnabled: true });
});

test("draft posts are not public but can be previewed by the admin", async () => {
  const draft = (
    await ctx.api.admin.post("/api/admin/blogs", article({ title: "Draft piece", status: "draft" }))
  ).body.data;
  assert.equal((await ctx.api.get(`/api/blogs/${draft.slug}`)).status, 404);
  assert.equal((await ctx.api.get(`/api/admin/preview/blogs/${draft.slug}`)).status, 401);
  assert.equal((await ctx.api.admin.get(`/api/admin/preview/blogs/${draft.slug}`)).status, 200);
});

test("site settings reject non-http links and sanitise About content", async () => {
  const settings = (await ctx.api.admin.get("/api/admin/site")).body.data;
  const bad = await ctx.api.admin.patch("/api/admin/site", {
    ...settings,
    socialLinks: { twitter: "javascript:alert(1)" },
  });
  assert.equal(bad.status, 422);
  const ok = await ctx.api.admin.patch("/api/admin/site", {
    ...settings,
    aboutContent: "<p>About<script>x</script></p>",
  });
  assert.equal(ok.body.data.aboutContent, "<p>About</p>");
  const site = (await ctx.api.get("/api/site")).body.data;
  assert.ok(site.settings.footerNote.includes("not an official government portal"));
});

test("upload signatures use fixed folders only", async () => {
  const ok = await ctx.api.admin.post("/api/admin/uploads/signature", {
    resourceType: "image",
    folder: "gallery",
  });
  assert.equal(ok.body.data.folder, "personal-site/gallery");
  assert.equal(ok.body.data.apiSecret, undefined);
  assert.equal(
    (await ctx.api.admin.post("/api/admin/uploads/signature", { resourceType: "image", folder: "../../x" }))
      .status,
    422
  );
});
