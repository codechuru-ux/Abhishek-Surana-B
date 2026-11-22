import mongoose from "mongoose";
import { Blog } from "../models/Blog.js";
import { Posting } from "../models/Posting.js";
import { Comment } from "../models/Comment.js";
import { Reaction } from "../models/Reaction.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { REACTION_TYPES } from "../constants/index.js";
import { uniqueSlug, calculateReadingTime } from "../utils/slugify.js";
import { sanitizeRichText, stripHtml, toPlainText } from "../utils/sanitize.js";
import { MediaService } from "./media.service.js";
import { SiteService } from "./site.service.js";

const POSTING_TAG_FIELDS = "place slug designation";

const notFound = () => new ApiError(HTTP_STATUS.NOT_FOUND, "Post not found");

const encodeCursor = (post) =>
  Buffer.from(`${new Date(post.publishedAt).toISOString()}|${post._id}`).toString("base64url");

const decodeCursor = (cursor) => {
  const [date, id] = Buffer.from(cursor, "base64url").toString().split("|");
  const publishedAt = new Date(date);
  if (Number.isNaN(publishedAt.getTime()) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, "Invalid cursor");
  }
  return { publishedAt, id: new mongoose.Types.ObjectId(id) };
};

const assertPostingExists = async (postingId) => {
  if (postingId && !(await Posting.exists({ _id: postingId }))) {
    throw new ApiError(HTTP_STATUS.UNPROCESSABLE_ENTITY, "Please correct the highlighted fields", [
      { field: "posting", message: "This posting no longer exists" },
    ]);
  }
};

/* Content rules that do not belong in the validator (sanitising, derived fields). */
const normalise = (data) => {
  const post = { ...data };

  if (post.type === "update") {
    post.content = toPlainText(post.content);
    post.excerpt = stripHtml(post.content).slice(0, 200);
    post.readingTimeMinutes = 1;
  } else {
    post.content = sanitizeRichText(post.content);
    const plain = stripHtml(post.content);
    post.excerpt = post.excerpt || `${plain.slice(0, 220)}${plain.length > 220 ? "…" : ""}`;
    post.readingTimeMinutes = calculateReadingTime(plain);
  }

  return post;
};

const slugSource = (post) => post.title || stripHtml(post.content).split(" ").slice(0, 8).join(" ");

const unpinOthers = (id) =>
  Blog.updateMany({ _id: { $ne: id }, isPinned: true }, { $set: { isPinned: false } });

export class BlogService {
  static async createPost(data) {
    await assertPostingExists(data.posting);
    const post = normalise(data);

    post.slug = await uniqueSlug(Blog, slugSource(post), { fallback: post.type });
    post.publishedAt = post.status === "published" ? new Date() : null;

    const created = await Blog.create(post);
    if (created.isPinned) await unpinOthers(created._id);
    return created;
  }

  static async updatePost(id, data) {
    const existing = await Blog.findById(id).lean();
    if (!existing) throw notFound();

    await assertPostingExists(data.posting);
    const post = normalise(data);

    // A slug changes only while the post has never been public, so shared links keep working.
    const titleChanged = slugSource(post) !== slugSource(existing);
    if (titleChanged && !existing.publishedAt) {
      post.slug = await uniqueSlug(Blog, slugSource(post), { fallback: post.type, excludeId: id });
    }

    if (post.status === "published" && !existing.publishedAt) post.publishedAt = new Date();

    const updated = await Blog.findByIdAndUpdate(
      id,
      { $set: post },
      { new: true, runValidators: true }
    ).lean();
    if (updated.isPinned) await unpinOthers(id);
    await MediaService.destroyRemoved(existing, updated);
    return updated;
  }

  static async setFlag(id, field, value) {
    const update = { [field]: value };

    if (field === "status" && value === "published") {
      const existing = await Blog.findById(id).select("publishedAt").lean();
      if (!existing) throw notFound();
      if (!existing.publishedAt) update.publishedAt = new Date();
    }

    const post = await Blog.findByIdAndUpdate(id, { $set: update }, { new: true }).lean();
    if (!post) throw notFound();
    if (field === "isPinned" && value) await unpinOthers(id);
    return post;
  }

  static async deletePost(id) {
    const post = await Blog.findById(id).lean();
    if (!post) throw notFound();

    await Promise.all([
      Blog.deleteOne({ _id: id }),
      Comment.deleteMany({ blog: id }),
      Reaction.deleteMany({ blog: id }),
    ]);
    await MediaService.destroyAll(post);
  }

  static async getAdminPosts({ page = 1, limit = 20, search, status, type, posting }) {
    const query = {};
    if (search) {
      const pattern = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      query.$or = [{ title: pattern }, { content: pattern }];
    }
    if (status) query.status = status;
    if (type === "update") query.type = "update";
    if (type === "article") query.type = { $ne: "update" };
    if (posting && mongoose.Types.ObjectId.isValid(posting)) query.posting = posting;

    const [posts, total] = await Promise.all([
      Blog.find(query)
        .sort({ isPinned: -1, updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("-content -seo")
        .populate("posting", POSTING_TAG_FIELDS)
        .lean(),
      Blog.countDocuments(query),
    ]);

    return { posts, total };
  }

  static async getAdminPost(id) {
    const post = await Blog.findById(id).lean();
    if (!post) throw notFound();
    return post;
  }

  /*
   * Public feed, newest first, with cursor pagination. The pinned post is
   * returned separately on the first page of the unfiltered feed.
   */
  static async getFeed({ type = "all", cursor, limit = 10, posting, visitorId }) {
    const base = { status: "published", publishedAt: { $ne: null } };
    if (type === "update") base.type = "update";
    if (type === "article") base.type = { $ne: "update" };
    if (posting) base.posting = new mongoose.Types.ObjectId(posting);

    // The pinned post leads the first page, so it is left out of every page of the list.
    const hasPinSlot = !posting && type === "all";
    const pinnedPost = hasPinSlot ? await Blog.findOne({ ...base, isPinned: true }).lean() : null;
    const pinned = cursor ? null : pinnedPost;

    const query = { ...base };
    if (pinnedPost) query._id = { $ne: pinnedPost._id };
    if (cursor) {
      const { publishedAt, id } = decodeCursor(cursor);
      query.$or = [{ publishedAt: { $lt: publishedAt } }, { publishedAt, _id: { $lt: id } }];
    }

    const rows = await Blog.find(query)
      .sort({ publishedAt: -1, _id: -1 })
      .limit(limit + 1)
      .select("-seo -gallery")
      .populate("posting", POSTING_TAG_FIELDS)
      .lean();

    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);

    if (pinned) await Blog.populate(pinned, { path: "posting", select: POSTING_TAG_FIELDS });

    const all = pinned ? [pinned, ...items] : items;
    const engaged = await BlogService.attachEngagement(all.map(toFeedItem), visitorId);

    return {
      pinned: pinned ? engaged[0] : null,
      items: pinned ? engaged.slice(1) : engaged,
      nextCursor: hasMore ? encodeCursor(items[items.length - 1]) : null,
    };
  }

  static async getPublicPostBySlug(slug, { visitorId, preview = false } = {}) {
    const query = preview ? { slug } : { slug, status: "published" };
    const post = await Blog.findOne(query).populate("posting", POSTING_TAG_FIELDS).lean();
    if (!post) throw notFound();

    const [withEngagement] = await BlogService.attachEngagement([post], visitorId);
    return withEngagement;
  }

  /* Approved comment counts, reaction counts and on/off switches for each post. */
  static async attachEngagement(posts, visitorId) {
    if (!posts.length) return posts;

    const ids = posts.map((post) => post._id);
    const [switches, commentCounts, reactionCounts, mine] = await Promise.all([
      SiteService.getInteractionSwitches(),
      Comment.aggregate([
        { $match: { blog: { $in: ids }, status: "approved" } },
        { $group: { _id: "$blog", count: { $sum: 1 } } },
      ]),
      Reaction.aggregate([
        { $match: { blog: { $in: ids } } },
        { $group: { _id: { blog: "$blog", type: "$reactionType" }, count: { $sum: 1 } } },
      ]),
      visitorId
        ? Reaction.find({ blog: { $in: ids }, visitorId })
            .select("blog reactionType")
            .lean()
        : [],
    ]);

    const comments = new Map(commentCounts.map((row) => [String(row._id), row.count]));
    const reactions = new Map();
    for (const row of reactionCounts) {
      const key = String(row._id.blog);
      const counts = reactions.get(key) || Object.fromEntries(REACTION_TYPES.map((t) => [t, 0]));
      counts[row._id.type] = row.count;
      reactions.set(key, counts);
    }
    const own = new Map(mine.map((row) => [String(row.blog), row.reactionType]));

    return posts.map((post) => {
      const key = String(post._id);
      const counts = reactions.get(key) || Object.fromEntries(REACTION_TYPES.map((t) => [t, 0]));
      return {
        ...post,
        commentCount: comments.get(key) || 0,
        reactions: {
          counts,
          total: Object.values(counts).reduce((sum, n) => sum + n, 0),
          mine: own.get(key) || null,
        },
        commentsOpen: switches.commentsEnabled && post.allowComments !== false,
        reactionsOpen: switches.reactionsEnabled && post.allowReactions !== false,
      };
    });
  }
}

/* Articles show a preview in the feed, not their full body. */
function toFeedItem(post) {
  const type = post.type || "article";
  if (type === "update") return { ...post, type };
  const { content, ...rest } = post;
  return {
    ...rest,
    type,
    readingTimeMinutes: post.readingTimeMinutes || calculateReadingTime(stripHtml(content)),
  };
}
