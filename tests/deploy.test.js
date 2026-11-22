import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

/* Child processes run in an empty folder with an explicit environment, so no real .env is ever loaded. */
const src = (file) => fileURLToPath(new URL(`../src/${file}`, import.meta.url));
let mongo;
let cwd;
let client;

before(async () => {
  mongo = await MongoMemoryServer.create();
  cwd = fs.mkdtempSync(path.join(os.tmpdir(), "surana-deploy-test-"));
  client = await mongoose.createConnection(mongo.getUri()).asPromise();
});
after(async () => {
  await client.close();
  await mongo.stop();
  fs.rmSync(cwd, { recursive: true, force: true });
});

/* Asynchronous on purpose: blocking this process would also block the in-memory MongoDB's log pipe. */
const run = (args, overrides = {}) =>
  new Promise((resolve) => {
    const options = {
      cwd,
      timeout: 30000,
      env: {
        PATH: process.env.PATH,
        NODE_ENV: "production",
        TRUST_PROXY: "1",
        MONGODB_URI: mongo.getUri("test"),
        JWT_SECRET: "x".repeat(48),
        FRONTEND_URL: "https://site.example",
        CLOUDINARY_CLOUD_NAME: "test",
        CLOUDINARY_API_KEY: "test",
        CLOUDINARY_API_SECRET: "test",
        ...overrides,
      },
    };
    execFile(process.execPath, args, options, (error, stdout, stderr) =>
      resolve({ status: error ? (error.code ?? "killed") : 0, stdout, stderr })
    );
  });

const loadEnv = (overrides) =>
  run(
    [
      "--input-type=module",
      "-e",
      `const { env } = await import(${JSON.stringify(src("config/env.js"))}); console.log(JSON.stringify(env.FRONTEND_ORIGINS));`,
    ],
    overrides
  );

test("production refuses a short JWT secret", async () => {
  assert.equal((await loadEnv({ JWT_SECRET: "short-secret" })).status, 1);
});

test("production requires an explicit proxy setting", async () => {
  assert.equal((await loadEnv({ TRUST_PROXY: "" })).status, 1);
});

test("frontend origins are normalised and each one is checked", async () => {
  const good = await loadEnv({ FRONTEND_URL: "https://a.example/, https://b.example" });
  assert.deepEqual(JSON.parse(good.stdout), ["https://a.example", "https://b.example"]);
  assert.equal((await loadEnv({ FRONTEND_URL: "https://a.example,not-a-url" })).status, 1);
});

test("blank optional variables, as in .env.example, are accepted", async () => {
  assert.equal((await loadEnv({ PORT: "", SITE_URL: "", ADMIN_EMAIL: "", ADMIN_PASSWORD: "" })).status, 0);
});

const state = async (db) => {
  const out = {};
  for (const { name } of await db.listCollections().toArray()) {
    out[name] = {
      docs: await db.collection(name).find().toArray(),
      indexes: await db.collection(name).indexes(),
    };
  }
  return JSON.stringify(Object.entries(out).sort());
};

test("the dry-run command changes no documents, collections or indexes", async () => {
  const db = client.getClient().db("dry");
  await db.collection("blogs").insertOne({ title: "Old", content: "c", status: "published" });
  await db.collection("profiles").insertOne({ officerName: "Test" });
  await db.collection("galleries").insertOne({ title: "Old photo" });
  const was = await state(db);
  for (const NODE_ENV of ["production", "development"]) {
    const res = await run([src("migrations/run-redesign.js")], {
      NODE_ENV,
      MONGODB_URI: mongo.getUri("dry"),
    });
    assert.equal(res.status, 0, res.stderr);
    assert.equal(await state(db), was, NODE_ENV);
  }
});

test("apply creates the unique indexes of every model", async () => {
  const res = await run([src("migrations/run-redesign.js"), "--apply"], {
    MONGODB_URI: mongo.getUri("applied"),
  });
  assert.equal(res.status, 0, res.stderr);
  const db = client.getClient().db("applied");
  for (const name of ["admins", "blogs", "reactions"]) {
    const indexes = await db
      .collection(name)
      .indexes()
      .catch(() => []);
    assert.ok(
      indexes.some((index) => index.unique),
      name
    );
  }
});

test("apply stops before writing when a unique index cannot be built", async () => {
  const db = client.getClient().db("duplicates");
  await db.collection("blogs").insertMany([
    { slug: "same", title: "A" },
    { slug: "same", title: "B" },
  ]);
  const was = await state(db);
  const res = await run([src("migrations/run-redesign.js"), "--apply"], {
    MONGODB_URI: mongo.getUri("duplicates"),
  });
  assert.notEqual(res.status, 0);
  assert.equal(await state(db), was);
});
