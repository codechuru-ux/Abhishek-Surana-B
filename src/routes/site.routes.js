import { Router } from "express";
import { SiteController } from "../controllers/site.controller.js";
import { protect, requireAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { updateSiteSchema, uploadSignatureSchema } from "../validators/site.validator.js";

const router = Router();
const admin = [protect, requireAdmin];

router.get("/site", SiteController.publicSite);
router.get("/sitemap", SiteController.sitemap);

router.get("/admin/site", ...admin, SiteController.settings);
router.patch("/admin/site", ...admin, validate(updateSiteSchema), SiteController.updateSettings);
router.get("/admin/dashboard", ...admin, SiteController.dashboard);
router.post(
  "/admin/uploads/signature",
  ...admin,
  validate(uploadSignatureSchema),
  SiteController.uploadSignature
);

export default router;
