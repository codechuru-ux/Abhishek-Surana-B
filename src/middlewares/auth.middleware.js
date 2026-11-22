import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AuthService } from "../services/auth.service.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { Admin } from "../models/Admin.js";
import { asyncHandler } from "../utils/asyncHandler.js";

/* Bearer token only. Cookies are ignored: browsers attach them to forged cross-site requests. */
export const protect = asyncHandler(async (req, res, next) => {
  let token = null;

  const authHeader = req.headers.authorization;

  if (authHeader?.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  }

  if (!token) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, "Authentication required.");
  }

  let decoded;

  try {
    decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, "Invalid authentication token.");
  }

  if (!decoded?.id) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, "Invalid authentication payload.");
  }

  const account = await Admin.findById(decoded.id).select("+password").lean();

  if (!account || decoded.v !== AuthService.passwordVersion(account.password)) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, "Please sign in again.");
  }

  delete account.password;
  req.admin = account;

  next();
});

export const requireAdmin = (req, res, next) => {
  if (!req.admin) {
    return next(new ApiError(HTTP_STATUS.UNAUTHORIZED, "Authentication required."));
  }

  const allowedRoles = ["admin", "super-admin"];

  if (!allowedRoles.includes(req.admin.role)) {
    return next(new ApiError(HTTP_STATUS.FORBIDDEN, "Administrative privileges required."));
  }

  next();
};
