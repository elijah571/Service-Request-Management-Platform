import type { RequestHandler } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

const STATE_CHANGING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * CSRF defence. State-changing requests must come from an allowlisted Origin
 * (or Referer fallback). Production rejects missing source headers; development
 * permits originless CLI clients. SameSite=Strict cookies provide another layer.
 */
export const originCheck: RequestHandler = (req, _res, next) => {
  if (!STATE_CHANGING.has(req.method)) return next();

  let origin = req.get("origin");
  if (!origin) {
    const referer = req.get("referer");
    if (referer) {
      try { origin = new URL(referer).origin; } catch { throw AppError.forbiddenOrigin(); }
    }
  }
  // Permit originless CLI clients in development/test. In production, cookie
  // authenticated unsafe requests must prove their same-site source.
  if (!origin) {
    if (env.isProduction) throw AppError.forbiddenOrigin();
    return next();
  }

  if (env.corsOrigins.includes(origin)) return next();

  throw AppError.forbiddenOrigin();
};
