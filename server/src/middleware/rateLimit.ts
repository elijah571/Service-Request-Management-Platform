import { rateLimit } from "express-rate-limit";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

/**
 * Builds a per-IP rate limiter. Applied to sensitive auth routes (login,
 * register, refresh) to blunt brute-force and credential-stuffing. The limit is
 * configurable so tests can run many requests without tripping it.
 *
 * Note: the store is in-memory per instance, so with several instances the real
 * limit multiplies. Moving it to Redis is listed in the scaling plan.
 */
export function createRateLimiter(max: number = env.RATE_LIMIT_MAX) {
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(AppError.rateLimited());
    },
  });
}

export const authRateLimiter = createRateLimiter();
