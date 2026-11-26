import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startApp } from "./helpers.js";

let ctx;
before(async () => {
  ctx = await startApp();
});
after(async () => {
  await ctx.stop();
});

const settings = async () => (await ctx.api.admin.get("/api/admin/site")).body.data;

test("admin can list awards and the public site shows them", async () => {
  const award = { title: "Test Award", year: "2025", givenBy: "Test Body", note: "For <b>work</b>" };
  await ctx.api.admin.patch("/api/admin/site", { ...(await settings()), awards: [award] }).expect(200);

  const res = await ctx.api.get("/api/site").expect(200);
  const [shown] = res.body.data.settings.awards;
  assert.equal(shown.title, "Test Award");
  assert.equal(shown.year, "2025");
  assert.equal(shown.givenBy, "Test Body");
  assert.equal(shown.note, "For <b>work</b>", "stored as text; the page renders it as text");
});

test("an award needs a title and the list is capped", async () => {
  const base = await settings();
  await ctx.api.admin.patch("/api/admin/site", { ...base, awards: [{ title: "" }] }).expect(422);
  const many = Array.from({ length: 21 }, (_, i) => ({ title: `Award ${i}` }));
  await ctx.api.admin.patch("/api/admin/site", { ...base, awards: many }).expect(422);
});

test("visitors cannot change awards", async () => {
  const res = await ctx.api.post("/api/admin/site", { awards: [{ title: "x" }] });
  assert.ok([401, 403, 404].includes(res.status));
  await ctx.api.get("/api/site").expect(200);
});
