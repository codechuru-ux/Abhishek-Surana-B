import mongoose from "mongoose";
import { Reaction } from "../models/Reaction.js";
import { Blog } from "../models/Blog.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { REACTION_TYPES } from "../constants/index.js";
import { SiteService } from "./site.service.js";

const emptyCounts = () => Object.fromEntries(REACTION_TYPES.map((type) => [type, 0]));

export class ReactionService {
  /* One reaction per visitor per post; `null` removes the visitor's reaction. */
  static async setReaction(blogId, visitorId, reactionType) {
    const blog = mongoose.isValidObjectId(blogId) ? await Blog.findById(blogId).lean() : null;
    if (blog?.status !== "published") throw new ApiError(HTTP_STATUS.NOT_FOUND, "Post not found");

    const { reactionsEnabled } = await SiteService.getInteractionSwitches();
    if (!reactionsEnabled || blog.allowReactions === false) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, "Reactions are turned off for this post");
    }

    if (reactionType === null) {
      await Reaction.deleteOne({ blog: blogId, visitorId });
    } else {
      await Reaction.updateOne({ blog: blogId, visitorId }, { $set: { reactionType } }, { upsert: true });
    }

    return ReactionService.getReactions(blogId, visitorId);
  }

  static async getReactions(blogId, visitorId = null) {
    if (!mongoose.isValidObjectId(blogId)) throw new ApiError(HTTP_STATUS.BAD_REQUEST, "Invalid post id");

    const [groups, own] = await Promise.all([
      Reaction.aggregate([
        { $match: { blog: new mongoose.Types.ObjectId(blogId) } },
        { $group: { _id: "$reactionType", count: { $sum: 1 } } },
      ]),
      visitorId ? Reaction.findOne({ blog: blogId, visitorId }).select("reactionType").lean() : null,
    ]);

    const counts = emptyCounts();
    for (const { _id, count } of groups) counts[_id] = count;

    return {
      counts,
      total: Object.values(counts).reduce((sum, n) => sum + n, 0),
      userReactions: own ? [own.reactionType] : [],
    };
  }
}
