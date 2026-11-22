import { Router } from "express";
import { CommentController, ReactionController } from "../controllers/engagement.controller.js";
import { protect, requireAdmin } from "../middlewares/auth.middleware.js";
import { commentLimiter, reactionLimiter } from "../middlewares/rateLimiter.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { createCommentSchema, updateCommentStatusSchema } from "../validators/comment.validator.js";
import { addReactionSchema } from "../validators/reaction.validator.js";

const router = Router();
const admin = [protect, requireAdmin];

router.get("/blogs/:blogId/comments", CommentController.listPublic);
router.post("/blogs/:blogId/comments", commentLimiter, validate(createCommentSchema), CommentController.add);
router.get("/blogs/:blogId/reactions", ReactionController.get);
router.post("/blogs/:blogId/reactions", reactionLimiter, validate(addReactionSchema), ReactionController.set);

router.get("/admin/comments", ...admin, CommentController.listAdmin);
router.patch(
  "/admin/comments/:id/status",
  ...admin,
  validate(updateCommentStatusSchema),
  CommentController.updateStatus
);
router.delete("/admin/comments/:id", ...admin, CommentController.remove);

export default router;
