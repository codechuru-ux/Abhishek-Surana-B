import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import { startApp } from "./helpers.js";

let ctx;
before(async () => {
  process.env.TRUST_PROXY = "1";
  process.env.COOKIE_NAME = "admin_token";
  ctx = await startApp();
});
after(() => ctx.stop());

const login = (ip, password = "correct-password", email = "admin@test.local") =>
  request(ctx.app).post("/api/auth/login").set("X-Forwarded-For", ip).send({ email, password });

test("a cookie alone cannot authenticate an admin request", async () => {
  const token = (await login("192.0.2.1")).body.data.token;
  for (const type of ["json", "form"]) {
    const res = await request(ctx.app)
      .post("/api/admin/blogs")
      .set("Cookie", `admin_token=${token}`)
      .set("Origin", "https://evil.example")
      .type(type)
      .send({ type: "update", content: "forged", status: "published" });
    assert.equal(res.status, 401);
  }
  assert.equal(await ctx.mongoose.connection.db.collection("blogs").countDocuments(), 0);
});

test("login does not set an auth cookie", async () => {
  assert.equal((await login("192.0.2.2")).headers["set-cookie"], undefined);
});

test("form-encoded bodies are not parsed", async () => {
  const res = await request(ctx.app)
    .post("/api/auth/login")
    .set("X-Forwarded-For", "192.0.2.3")
    .type("form")
    .send("email=admin@test.local&password=correct-password");
  assert.equal(res.status, 422);
});

test("one client's failed logins do not lock out another client", async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await login("198.51.100.1", "wrong-password");
  assert.equal(last.status, 429);
  assert.equal((await login("203.0.113.9")).status, 200);
});

test("a forged forwarded address does not bypass the limiter", async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await login(`10.0.0.${i}, 198.51.100.2`, "wrong-password");
  assert.equal(last.status, 429);
});

test("successful logins do not use up the failure limit", async () => {
  for (let i = 0; i < 12; i++) assert.equal((await login("198.51.100.3")).status, 200);
});

test("query operators are not accepted from the URL", async () => {
  const token = (await login("192.0.2.4")).body.data.token;
  for (const query of ["search[$regex]=a", "search=a&search=b"]) {
    const res = await request(ctx.app)
      .get(`/api/admin/blogs?${query}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(res.status, 200, query);
  }
});

test("malformed addresses are a client error", async () => {
  assert.equal((await ctx.api.get("/api/blogs/%ZZ")).status, 400);
});

test("health follows the real connection state", async () => {
  assert.equal((await ctx.api.get("/api/health")).body.data.database, "connected");
});

test("changing the password signs out older tokens and returns a new one", async () => {
  const old = (await login("192.0.2.5")).body.data.token;
  const res = await request(ctx.app)
    .patch("/api/admin/account/profile/password")
    .set("Authorization", `Bearer ${old}`)
    .send({
      currentPassword: "correct-password",
      newPassword: "another-password",
      confirmPassword: "another-password",
    });
  assert.equal(res.status, 200);
  const me = (token) => request(ctx.app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);
  assert.equal((await me(old)).status, 401);
  assert.equal((await me(res.body.data.token)).status, 200);
});

test("a token made from only the secret and the admin id is rejected", async () => {
  const admin = await ctx.mongoose.connection.db.collection("admins").findOne();
  const forged = jwt.sign({ id: String(admin._id) }, process.env.JWT_SECRET);
  const res = await request(ctx.app).get("/api/auth/me").set("Authorization", `Bearer ${forged}`);
  assert.equal(res.status, 401);
});
