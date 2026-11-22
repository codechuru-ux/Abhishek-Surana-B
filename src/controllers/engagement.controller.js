import { CommentService } from "../services/comment.service.js";
import { ReactionService } from "../services/reaction.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { pageParams, queryText } from "../utils/pagination.js";

const visitorOf = (req) =>
  typeof req.query.visitorId === "string" ? req.query.visitorId.slice(0, 100) : null;

export class CommentController {
  static add = asyncHandler(async (req, res) => {
    const comment = await CommentService.addComment(req.params.blogId, req.body);
    return ApiResponse.success(
      res,
      "Your comment will appear once it is approved.",
      comment,
      HTTP_STATUS.CREATED
    );
  });

  static listPublic = asyncHandler(async (req, res) => {
    const { page, limit } = pageParams(req.query);
    const { comments, total } = await CommentService.getPublicComments(req.params.blogId, { page, limit });
    return ApiResponse.paginated(res, "Comments retrieved", comments, { page, limit, total });
  });

  static listAdmin = asyncHandler(async (req, res) => {
    const { page, limit } = pageParams(req.query);
    const { comments, total } = await CommentService.getAdminComments({
      status: queryText(req.query.status),
      blogId: queryText(req.query.blogId),
      page,
      limit,
    });
    return ApiResponse.paginated(res, "Comments retrieved", comments, { page, limit, total });
  });

  static updateStatus = asyncHandler(async (req, res) => {
    const comment = await CommentService.updateStatus(req.params.id, req.body.status);
    return ApiResponse.success(res, `Comment ${req.body.status}`, comment);
  });

  static remove = asyncHandler(async (req, res) => {
    await CommentService.deleteComment(req.params.id);
    return ApiResponse.success(res, "Comment deleted");
  });
}

export class ReactionController {
  static get = asyncHandler(async (req, res) =>
    ApiResponse.success(
      res,
      "Reactions fetched",
      await ReactionService.getReactions(req.params.blogId, visitorOf(req))
    )
  );

  static set = asyncHandler(async (req, res) => {
    const { visitorId, reactionType } = req.body;
    return ApiResponse.success(
      res,
      "Reaction saved",
      await ReactionService.setReaction(req.params.blogId, visitorId, reactionType)
    );
  });
}
