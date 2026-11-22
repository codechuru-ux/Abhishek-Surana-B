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

test("migration does not publish biography claims that have no source", async () => {
  const { runRedesignMigration } = await import("../src/migrations/redesign.js");
  await runRedesignMigration({ apply: true });

  const res = await ctx.api.get("/api/site").expect(200);
  const { aboutContent, education } = res.body.data.settings;
  const shown = `${aboutContent} ${JSON.stringify(education)}`;

  for (const claim of [
    /Forest/i,
    /Rank 2\b/,
    /Central Academy/i,
    /200[3-8]|2011/,
    /\bNSS\b/,
    /Abu Road/,
    /government-linked/,
  ]) {
    assert.doesNotMatch(shown, claim);
  }
  assert.match(aboutContent, /All India Rank 10 in 2017/);
  assert.deepEqual(
    education.map(({ institution, year }) => [institution, year]),
    [
      ["Bhilwara", ""],
      ["Indian Institute of Technology Delhi", ""],
    ]
  );
});
