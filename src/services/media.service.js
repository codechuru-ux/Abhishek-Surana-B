import mongoose from "mongoose";
import { cloudinary } from "../config/cloudinary.js";
import { env } from "../config/env.js";
import { logger } from "../config/logger.js";

export const UPLOAD_ROOT = "personal-site";
export const UPLOAD_FOLDERS = [
  "posts",
  "postings",
  "gallery",
  "site",
  "testimonials",
  "documents",
  "initiatives",
];

/* Folders this app uploads into (old + new); nothing else is ever deleted. */
const MANAGED_PREFIXES = [`${UPLOAD_ROOT}/`, "DM-Churu/", "dm-churu/"];

const resourceTypeOf = (url = "") => {
  if (url.includes("/video/upload/")) return "video";
  if (url.includes("/raw/upload/")) return "raw";
  return "image";
};

/* Every Cloudinary asset referenced anywhere inside a document. */
export const collectAssets = (value, found = new Map()) => {
  if (!value || typeof value !== "object") return found;

  if (Array.isArray(value)) {
    value.forEach((item) => collectAssets(item, found));
    return found;
  }

  if (typeof value.public_id === "string" && typeof value.secure_url === "string") {
    found.set(value.public_id, resourceTypeOf(value.secure_url));
    return found;
  }

  Object.values(value).forEach((item) => collectAssets(item, found));
  return found;
};

/*
 * Assets that no document references any more. The migration copies images
 * between collections, and article HTML can link to an asset by URL, so every
 * collection is searched, including legacy ones.
 */
const unreferenced = async (assets) => {
  const unused = new Map(assets);
  const collections = await mongoose.connection.db.collections();
  for (const collection of collections) {
    for await (const doc of collection.find({})) {
      const text = JSON.stringify(doc);
      for (const id of unused.keys()) {
        if ([`"public_id":"${id}"`, `/${id}.`, `/${id}\\"`, `/${id}"`].some((ref) => text.includes(ref))) {
          unused.delete(id);
        }
      }
      if (!unused.size) return unused;
    }
  }
  return unused;
};

const destroy = async (assets) => {
  const managed = [...assets].filter(([id]) => MANAGED_PREFIXES.some((prefix) => id.startsWith(prefix)));
  if (!managed.length) return;

  let unused;
  try {
    unused = await unreferenced(managed);
  } catch (error) {
    logger.error(`Media cleanup skipped, references could not be checked: ${error.message}`);
    return;
  }

  await Promise.all(
    [...unused].map(async ([publicId, resourceType]) => {
      try {
        await cloudinary.uploader.destroy(publicId, { resource_type: resourceType, invalidate: true });
      } catch (error) {
        logger.error(`Cloudinary deletion failed [${publicId}]: ${error.message}`);
      }
    })
  );
};

export class MediaService {
  /*
   * Signed parameters so the admin browser uploads straight to Cloudinary
   * (with progress, and large files never pass through our server).
   */
  static createUploadSignature(resourceType, folderKey) {
    const timestamp = Math.round(Date.now() / 1000);
    const folder = `${UPLOAD_ROOT}/${folderKey}`;
    const signature = cloudinary.utils.api_sign_request({ timestamp, folder }, env.CLOUDINARY_API_SECRET);

    return {
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      resourceType,
      folder,
      timestamp,
      signature,
    };
  }

  /* Deletes assets that were in `before` but are no longer in `after`. */
  static async destroyRemoved(before, after) {
    const previous = collectAssets(before);
    for (const publicId of collectAssets(after).keys()) previous.delete(publicId);
    await destroy(previous);
  }

  static async destroyAll(doc) {
    await destroy(collectAssets(doc));
  }
}
