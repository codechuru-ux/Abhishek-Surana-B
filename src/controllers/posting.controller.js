import { PostingService } from "../services/posting.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";

export class PostingController {
  static listPublic = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Postings fetched", await PostingService.getPublicPostings())
  );

  static page = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Posting retrieved", await PostingService.getPostingPage(req.params.slug))
  );

  static previewPage = asyncHandler(async (req, res) =>
    ApiResponse.success(
      res,
      "Preview retrieved",
      await PostingService.getPostingPage(req.params.slug, { preview: true })
    )
  );

  static initiative = asyncHandler(async (req, res) =>
    ApiResponse.success(
      res,
      "Initiative retrieved",
      await PostingService.getInitiativePage(req.params.slug, req.params.initiativeSlug)
    )
  );

  static previewInitiative = asyncHandler(async (req, res) =>
    ApiResponse.success(
      res,
      "Preview retrieved",
      await PostingService.getInitiativePage(req.params.slug, req.params.initiativeSlug, { preview: true })
    )
  );

  static listAdmin = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Postings retrieved", await PostingService.getAdminPostings())
  );

  static get = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Posting retrieved", await PostingService.getAdminPosting(req.params.id))
  );

  static create = asyncHandler(async (req, res) =>
    ApiResponse.success(
      res,
      "Posting saved",
      await PostingService.createPosting(req.body),
      HTTP_STATUS.CREATED
    )
  );

  static update = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Posting saved", await PostingService.updatePosting(req.params.id, req.body))
  );

  static remove = asyncHandler(async (req, res) => {
    await PostingService.deletePosting(req.params.id);
    return ApiResponse.success(res, "Posting deleted");
  });
}
