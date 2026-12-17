import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError";
import { requireUser } from "./authenticate";
import type { UserRole } from "../generated/prisma/client";

/**
 * Role guard. Must run after `authenticate`. Returns 403 when the signed-in
 * user's role is not in the allowed set. Because it is attached at the route, a
 * new admin endpoint is protected as soon as it joins the admin route group.
 */
export function authorize(...roles: UserRole[]): RequestHandler {
  return (_req, res, next) => {
    const user = requireUser(res);
    if (!roles.includes(user.role)) {
      throw AppError.forbidden();
    }
    next();
  };
}
