import { InitiativeService, GalleryService } from "../services/content.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { pageParams } from "../utils/pagination.js";

/* Standard admin handlers for a posting-linked collection service. */
export const collectionController = (service) => ({
  list: asyncHandler(async (req, res) =>
    ApiResponse.success(res, "List retrieved", await service.list(req.query))
  ),
  get: asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Item retrieved", await service.get(req.params.id))
  ),
  create: asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Saved", await service.create(req.body), HTTP_STATUS.CREATED)
  ),
  update: asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Saved", await service.update(req.params.id, req.body))
  ),
  remove: asyncHandler(async (req, res) => {
    await service.remove(req.params.id);
    return ApiResponse.success(res, "Deleted");
  }),
  reorder: asyncHandler(async (req, res) => {
    await service.reorder(req.body.ids);
    return ApiResponse.success(res, "Order saved");
  }),
});

export class GalleryController {
  static bulkCreate = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Photos added", await GalleryService.bulkCreate(req.body), HTTP_STATUS.CREATED)
  );

  static listPublic = asyncHandler(async (req, res) => {
    const { page, limit } = pageParams(req.query, { defaultLimit: 30, maxLimit: 60 });
    const posting = typeof req.query.posting === "string" ? req.query.posting.slice(0, 120) : undefined;
    const { items, total, filters } = await GalleryService.getPublic({ posting, page, limit });
    return res.json({
      success: true,
      message: "Gallery fetched",
      data: items,
      filters,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  });
}

export class InitiativeController {
  static locateLegacy = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Initiative located", await InitiativeService.findLegacy(req.params.slug))
  );
}
