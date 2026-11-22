import { SiteService } from "../services/site.service.js";
import { MediaService } from "../services/media.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export class SiteController {
  static publicSite = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Site fetched", await SiteService.getPublicSite())
  );

  static sitemap = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Sitemap entries", await SiteService.getSitemapEntries())
  );

  static settings = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Settings retrieved", await SiteService.getSettings())
  );

  static updateSettings = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Settings saved", await SiteService.updateSettings(req.body))
  );

  static dashboard = asyncHandler(async (req, res) =>
    ApiResponse.success(res, "Dashboard", await SiteService.getDashboard())
  );

  static uploadSignature = (req, res) =>
    ApiResponse.success(
      res,
      "Upload signature created",
      MediaService.createUploadSignature(req.body.resourceType, req.body.folder)
    );
}
