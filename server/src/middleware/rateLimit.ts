import { rateLimit } from "express-rate-limit";
import { RedisStore, type RedisReply } from "rate-limit-redis";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";
import { redisClient } from "../lib/redis";

/**
 * Builds a per-IP rate limiter. Applied to sensitive auth routes (login,
 * register, refresh) to blunt brute-force and credential-stuffing. The limit is
 * configurable so tests can run many requests without tripping it.
 *
 * A Redis store shares counters across instances. The in-memory store remains
 * available for local development when REDIS_URL is not configured.
 */
export function createRateLimiter(max: number, prefix: string) {
  const client = redisClient;
  const store = client
    ? new RedisStore({
        prefix,
        sendCommand: (...args: string[]) => client.sendCommand(args) as Promise<RedisReply>,
      })
    : undefined;
  return rateLimit({
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...(store ? { store } : {}),
    handler: (_req, _res, next) => {
      next(AppError.rateLimited());
    },
  });
}

export const globalRateLimiter = createRateLimiter(env.GLOBAL_RATE_LIMIT_MAX, "srm:rl:global:");
export const authRateLimiter = createRateLimiter(env.RATE_LIMIT_MAX, "srm:rl:auth:");
