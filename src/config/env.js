import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

/* A blank value (as copied from .env.example) means "not set". */
const given = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value.trim() !== ""));

/* CORS compares origins exactly, so a trailing slash must not survive. */
const origins = z.string().transform((value, ctx) => {
  const list = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const valid = list.every((item) => /^https?:\/\/[^/\s]+\/?$/i.test(item) && URL.canParse(item));
  if (!list.length || !valid) {
    ctx.addIssue({
      code: "custom",
      message: "FRONTEND_URL must be one or more origins, like https://example.com",
    });
    return z.NEVER;
  }
  return list.map((item) => new URL(item).origin);
});

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(5000),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    /* Number of reverse proxies in front of the API. Too high lets clients forge their IP. */
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).optional(),
    /* Set by Render itself. */
    RENDER: z
      .string()
      .optional()
      .transform((value) => value === "true"),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    JWT_SECRET: z.string().min(8, "JWT_SECRET must be at least 8 characters long"),
    JWT_EXPIRES_IN: z.string().default("7d"),
    FRONTEND_URL: origins,
    CLOUDINARY_CLOUD_NAME: z.string().min(1, "CLOUDINARY_CLOUD_NAME is required"),
    CLOUDINARY_API_KEY: z.string().min(1, "CLOUDINARY_API_KEY is required"),
    CLOUDINARY_API_SECRET: z.string().min(1, "CLOUDINARY_API_SECRET is required"),
    ADMIN_NAME: z.string().default("Abhishek Surana, IAS"),
    ADMIN_EMAIL: z.string().email().optional(),
    ADMIN_PASSWORD: z.string().min(8).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV !== "production") return;
    const problem = (path, message) => ctx.addIssue({ code: "custom", path: [path], message });
    if (value.JWT_SECRET.length < 32) {
      problem("JWT_SECRET", "Use at least 32 random characters in production (openssl rand -hex 48)");
    }
    if (value.TRUST_PROXY === undefined && !value.RENDER) {
      problem("TRUST_PROXY", "Set the number of proxies in front of the API (0 if there is none)");
    }
  });

const parsedEnv = envSchema.safeParse(given);

if (!parsedEnv.success) {
  console.error("Invalid environment variables configuration:");
  console.error(JSON.stringify(parsedEnv.error.format(), null, 2));
  process.exit(1);
}

const { FRONTEND_URL, ...values } = parsedEnv.data;

export const env = { ...values, FRONTEND_ORIGINS: FRONTEND_URL, TRUST_PROXY: values.TRUST_PROXY ?? 0 };
