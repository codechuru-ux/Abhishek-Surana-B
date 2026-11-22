import { Router } from "express";
import healthRoutes from "./health.routes.js";
import authRoutes from "./auth.routes.js";
import adminRoutes from "./admin.routes.js";
import siteRoutes from "./site.routes.js";
import blogRoutes from "./blog.routes.js";
import engagementRoutes from "./engagement.routes.js";
import postingRoutes from "./posting.routes.js";
import contentRoutes from "./content.routes.js";

const router = Router();

router.use("/", healthRoutes);
router.use("/auth", authRoutes);
router.use("/admin/account", adminRoutes);
router.use("/", siteRoutes);
router.use("/", blogRoutes);
router.use("/", engagementRoutes);
router.use("/", postingRoutes);
router.use("/", contentRoutes);

export default router;
