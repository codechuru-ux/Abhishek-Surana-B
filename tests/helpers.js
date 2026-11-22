import { MongoMemoryServer } from "mongodb-memory-server";

/*
 * Starts an in-memory MongoDB and loads the app with test settings.
 * Cloudinary is never contacted: deletes are recorded instead.
 */
export async function startApp() {
  const mongo = await MongoMemoryServer.create();
  Object.assign(process.env, {
    NODE_ENV: "test",
    MONGODB_URI: mongo.getUri(),
    JWT_SECRET: "test-secret-value",
    FRONTEND_URL: "http://localhost:5173",
    CLOUDINARY_CLOUD_NAME: "test-cloud",
    CLOUDINARY_API_KEY: "test-key",
    CLOUDINARY_API_SECRET: "test-api-secret",
  });

  const mongoose = (await import("mongoose")).default;
  const { cloudinary } = await import("../src/config/cloudinary.js");
  const destroyed = [];
  cloudinary.uploader.destroy = async (publicId) => {
    destroyed.push(publicId);
    return { result: "ok" };
  };

  await mongoose.connect(mongo.getUri());
  const app = (await import("../src/app.js")).default;
  const { Admin } = await import("../src/models/Admin.js");
  await Admin.create({ name: "Test Admin", email: "admin@test.local", password: "correct-password" });

  const request = (await import("supertest")).default;
  const login = await request(app)
    .post("/api/auth/login")
    .send({ email: "admin@test.local", password: "correct-password" });
  const token = login.body.data.token;

  const api = {
    get: (url) => request(app).get(url),
    post: (url, body) => request(app).post(url).send(body),
    admin: {
      get: (url) => request(app).get(url).set("Authorization", `Bearer ${token}`),
      post: (url, body) => request(app).post(url).set("Authorization", `Bearer ${token}`).send(body),
      patch: (url, body) => request(app).patch(url).set("Authorization", `Bearer ${token}`).send(body),
      delete: (url) => request(app).delete(url).set("Authorization", `Bearer ${token}`),
    },
  };

  const stop = async () => {
    await mongoose.disconnect();
    await mongo.stop();
  };

  return { app, api, destroyed, mongoose, stop };
}

export const cdnImage = (name) => ({
  public_id: `personal-site/posts/${name}`,
  secure_url: `https://res.cloudinary.com/test-cloud/image/upload/v1/personal-site/posts/${name}.jpg`,
  width: 1200,
  height: 800,
});

export const postingBody = (overrides = {}) => ({
  place: "Test Place",
  designation: "Test Designation",
  summary: "Test summary text",
  status: "published",
  ...overrides,
});
