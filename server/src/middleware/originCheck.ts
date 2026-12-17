import type { RequestHandler } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * CSRF defence. For state-changing methods, if an `Origin` header is present it
 * must be in the allowlist. A missing `Origin` is accepted (non-browser clients,
 * same-origin GETs upgraded, server-to-server). Combined with SameSite=Strict
 * cookies this blocks cross-site request forgery.
 */
export const originCheck: RequestHandler = (req, _res, next) => {
  if (!STATE_CHANGING.has(req.method)) return next();

  const origin = req.get("origin");
  if (!origin) return next();

  if (env.corsOrigins.includes(origin)) return next();

  throw AppError.forbiddenOrigin();
};
