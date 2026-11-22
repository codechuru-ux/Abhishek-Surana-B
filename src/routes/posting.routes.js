import { Router } from "express";
import { PostingController } from "../controllers/posting.controller.js";
import { protect, requireAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { savePostingSchema } from "../validators/posting.validator.js";

const router = Router();
const admin = [protect, requireAdmin];

router.get("/postings", PostingController.listPublic);
router.get("/postings/:slug", PostingController.page);
router.get("/postings/:slug/initiatives/:initiativeSlug", PostingController.initiative);

router.get("/admin/preview/postings/:slug", ...admin, PostingController.previewPage);
router.get(
  "/admin/preview/postings/:slug/initiatives/:initiativeSlug",
  ...admin,
  PostingController.previewInitiative
);
router.get("/admin/postings", ...admin, PostingController.listAdmin);
router.get("/admin/postings/:id", ...admin, PostingController.get);
router.post("/admin/postings", ...admin, validate(savePostingSchema), PostingController.create);
router.patch("/admin/postings/:id", ...admin, validate(savePostingSchema), PostingController.update);
router.delete("/admin/postings/:id", ...admin, PostingController.remove);

export default router;
