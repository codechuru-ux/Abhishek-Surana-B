import { Router } from "express";
import { BlogController } from "../controllers/blog.controller.js";
import { protect, requireAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { savePostSchema, toggleSchema, feedQuerySchema } from "../validators/blog.validator.js";

const router = Router();
const admin = [protect, requireAdmin];

/* ================= PUBLIC ================= */

router.get("/blogs/feed", validate(feedQuerySchema), BlogController.getFeed);
router.get("/blogs/:slug", BlogController.getPublicPostBySlug);

/* ================= ADMIN ================= */

router.get("/admin/preview/blogs/:slug", ...admin, BlogController.previewPost);
router.get("/admin/blogs", ...admin, BlogController.getAdminPosts);
router.get("/admin/blogs/:id", ...admin, BlogController.getAdminPost);
router.post("/admin/blogs", ...admin, validate(savePostSchema), BlogController.createPost);
router.patch("/admin/blogs/:id", ...admin, validate(savePostSchema), BlogController.updatePost);
router.delete("/admin/blogs/:id", ...admin, BlogController.deletePost);
router.patch(
  "/admin/blogs/:id/publish",
  ...admin,
  validate(toggleSchema("publish")),
  BlogController.togglePublish
);
router.patch("/admin/blogs/:id/pin", ...admin, validate(toggleSchema("isPinned")), BlogController.togglePin);
router.patch(
  "/admin/blogs/:id/featured",
  ...admin,
  validate(toggleSchema("featured")),
  BlogController.toggleFeatured
);

export default router;
