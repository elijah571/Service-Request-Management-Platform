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
 *
 * `passOnStoreError` makes a Redis outage fail *open*: if the store cannot be
 * reached (and with `disableOfflineQueue` the client rejects at once), the
 * request is allowed through un-limited rather than 500ing. The global limiter
 * wraps every route, so failing closed would turn a cache outage into a total
 * API outage — the brief, bounded loss of rate limiting is the safer trade.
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
    passOnStoreError: true,
    ...(store ? { store } : {}),
    handler: (_req, _res, next) => {
      next(AppError.rateLimited());
    },
  });
}

export const globalRateLimiter = createRateLimiter(env.GLOBAL_RATE_LIMIT_MAX, "srm:rl:global:");
export const authRateLimiter = createRateLimiter(env.RATE_LIMIT_MAX, "srm:rl:auth:");
