import mongoose from "mongoose";
import { Comment } from "../models/Comment.js";
import { Blog } from "../models/Blog.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { SiteService } from "./site.service.js";

const notFound = (what = "Comment") => new ApiError(HTTP_STATUS.NOT_FOUND, `${what} not found`);

export class CommentService {
  /* New comments are hidden until the admin approves them. */
  static async addComment(blogId, { visitorId, name, content }) {
    const blog = mongoose.isValidObjectId(blogId) ? await Blog.findById(blogId).lean() : null;
    if (blog?.status !== "published") throw notFound("Post");

    const { commentsEnabled } = await SiteService.getInteractionSwitches();
    if (!commentsEnabled || blog.allowComments === false) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, "Comments are closed for this post");
    }

    const comment = await Comment.create({ blog: blogId, visitorId, name, content, status: "pending" });
    const { _id, status, createdAt } = comment;
    return { _id, name: comment.name, content: comment.content, status, createdAt };
  }

  static async getPublicComments(blogId, { page = 1, limit = 20 }) {
    if (!mongoose.isValidObjectId(blogId)) throw notFound("Post");
    const query = { blog: blogId, status: "approved" };
    const [comments, total] = await Promise.all([
      Comment.find(query)
        .select("name content createdAt")
        .sort("-createdAt")
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Comment.countDocuments(query),
    ]);
    return { comments, total };
  }

  static async getAdminComments({ page = 1, limit = 20, status, blogId }) {
    const query = {};
    if (status) query.status = status;
    if (blogId && mongoose.isValidObjectId(blogId)) query.blog = blogId;

    const [comments, total] = await Promise.all([
      Comment.find(query)
        .populate("blog", "title slug type excerpt")
        .sort("-createdAt")
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Comment.countDocuments(query),
    ]);
    return { comments, total };
  }

  static async updateStatus(id, status) {
    const comment = await Comment.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    ).lean();
    if (!comment) throw notFound();
    return comment;
  }

  static async deleteComment(id) {
    if (!(await Comment.findByIdAndDelete(id))) throw notFound();
  }
}
