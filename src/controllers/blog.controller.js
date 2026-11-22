import { BlogService } from "../services/blog.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { pageParams, queryText } from "../utils/pagination.js";

const visitorOf = (req) =>
  typeof req.query.visitorId === "string" && req.query.visitorId.length <= 100
    ? req.query.visitorId
    : undefined;

export class BlogController {
  static getFeed = asyncHandler(async (req, res) => {
    const feed = await BlogService.getFeed(req.validatedQuery);
    return ApiResponse.success(res, "Feed fetched", feed);
  });

  static getPublicPostBySlug = asyncHandler(async (req, res) => {
    const post = await BlogService.getPublicPostBySlug(req.params.slug, { visitorId: visitorOf(req) });
    return ApiResponse.success(res, "Post retrieved", post);
  });

  static previewPost = asyncHandler(async (req, res) => {
    const post = await BlogService.getPublicPostBySlug(req.params.slug, { preview: true });
    return ApiResponse.success(res, "Preview retrieved", post);
  });

  static getAdminPosts = asyncHandler(async (req, res) => {
    const { page, limit } = pageParams(req.query);
    const { posts, total } = await BlogService.getAdminPosts({
      search: queryText(req.query.search),
      status: queryText(req.query.status),
      type: queryText(req.query.type),
      posting: queryText(req.query.posting),
      page,
      limit,
    });
    return ApiResponse.paginated(res, "Posts retrieved", posts, { page, limit, total });
  });

  static getAdminPost = asyncHandler(async (req, res) => {
    const post = await BlogService.getAdminPost(req.params.id);
    return ApiResponse.success(res, "Post retrieved", post);
  });

  static createPost = asyncHandler(async (req, res) => {
    const post = await BlogService.createPost(req.body);
    return ApiResponse.success(res, "Post saved", post, HTTP_STATUS.CREATED);
  });

  static updatePost = asyncHandler(async (req, res) => {
    const post = await BlogService.updatePost(req.params.id, req.body);
    return ApiResponse.success(res, "Post saved", post);
  });

  static deletePost = asyncHandler(async (req, res) => {
    await BlogService.deletePost(req.params.id);
    return ApiResponse.success(res, "Post deleted");
  });

  static togglePublish = asyncHandler(async (req, res) => {
    const post = await BlogService.setFlag(req.params.id, "status", req.body.publish ? "published" : "draft");
    return ApiResponse.success(res, req.body.publish ? "Post published" : "Post moved to drafts", post);
  });

  static togglePin = asyncHandler(async (req, res) => {
    const post = await BlogService.setFlag(req.params.id, "isPinned", req.body.isPinned);
    return ApiResponse.success(res, req.body.isPinned ? "Post pinned" : "Post unpinned", post);
  });

  static toggleFeatured = asyncHandler(async (req, res) => {
    const post = await BlogService.setFlag(req.params.id, "featured", req.body.featured);
    return ApiResponse.success(res, "Sidebar setting saved", post);
  });
}
