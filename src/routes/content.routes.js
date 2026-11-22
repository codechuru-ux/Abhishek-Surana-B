import { Router } from "express";
import {
  collectionController,
  GalleryController,
  InitiativeController,
} from "../controllers/content.controller.js";
import { protect, requireAdmin } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { reorderSchema } from "../validators/common.js";
import {
  saveInitiativeSchema,
  createGallerySchema,
  bulkGallerySchema,
  updateGallerySchema,
  saveTestimonialSchema,
} from "../validators/content.validator.js";
import { InitiativeService, GalleryService, TestimonialService } from "../services/content.service.js";

const router = Router();
const admin = [protect, requireAdmin];

/* Admin CRUD + reorder for initiatives, gallery photos and testimonials. */
const mount = (path, service, { create, update }) => {
  const controller = collectionController(service);
  router.get(`/admin/${path}`, ...admin, controller.list);
  router.patch(`/admin/${path}/reorder`, ...admin, validate(reorderSchema), controller.reorder);
  router.get(`/admin/${path}/:id`, ...admin, controller.get);
  router.post(`/admin/${path}`, ...admin, validate(create), controller.create);
  router.patch(`/admin/${path}/:id`, ...admin, validate(update), controller.update);
  router.delete(`/admin/${path}/:id`, ...admin, controller.remove);
};

router.post("/admin/gallery/bulk", ...admin, validate(bulkGallerySchema), GalleryController.bulkCreate);
mount("initiatives", InitiativeService, { create: saveInitiativeSchema, update: saveInitiativeSchema });
mount("gallery", GalleryService, { create: createGallerySchema, update: updateGallerySchema });
mount("testimonials", TestimonialService, { create: saveTestimonialSchema, update: saveTestimonialSchema });

router.get("/gallery", GalleryController.listPublic);
router.get("/initiatives/:slug", InitiativeController.locateLegacy);

export default router;
