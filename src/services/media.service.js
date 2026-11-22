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

const destroy = async (assets) => {
  await Promise.all(
    [...assets.entries()]
      .filter(([publicId]) => MANAGED_PREFIXES.some((prefix) => publicId.startsWith(prefix)))
      .map(async ([publicId, resourceType]) => {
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
