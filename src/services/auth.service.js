import crypto from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Admin } from "../models/Admin.js";
import { ApiError } from "../utils/ApiError.js";
import { HTTP_STATUS } from "../constants/httpStatusCodes.js";
import { env } from "../config/env.js";

/* Compared against when the email is unknown, so both failures take the same time. */
let unknownAccountHash;

export class AuthService {
  /* Changes with the password, so older tokens stop working. */
  static passwordVersion(passwordHash) {
    return crypto.createHmac("sha256", env.JWT_SECRET).update(passwordHash).digest("base64url").slice(0, 22);
  }

  static generateToken(admin) {
    return jwt.sign({ id: admin._id.toString(), v: this.passwordVersion(admin.password) }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN,
    });
  }

  static async login(email, password) {
    const admin = await Admin.findOne({ email }).select("+password");

    if (!admin) {
      unknownAccountHash ??= bcrypt.hash("no-such-account", 12);
      await bcrypt.compare(password, await unknownAccountHash);
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, "Invalid credentials");
    }
    if (!(await admin.comparePassword(password))) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, "Invalid credentials");
    }

    const token = this.generateToken(admin);
    const adminObject = admin.toObject();
    delete adminObject.password;

    return { admin: adminObject, token };
  }
}
