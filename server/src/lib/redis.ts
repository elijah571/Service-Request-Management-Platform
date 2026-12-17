import { createClient } from "redis";
import { env } from "../config/env";
import { logger } from "./logger";

export const redisClient = env.REDIS_URL
  ? createClient({
      url: env.REDIS_URL,
      socket: {
        connectTimeout: 3_000,
        reconnectStrategy: (retries) => retries > 5 ? new Error("Redis reconnect limit reached") : Math.min(retries * 250, 2_000),
      },
    })
  : null;

redisClient?.on("error", (err) => logger.warn({ err }, "Redis connection error"));

export async function connectRedis(): Promise<void> {
  if (redisClient && !redisClient.isOpen) await redisClient.connect();
}

export async function disconnectRedis(): Promise<void> {
  if (redisClient?.isOpen) await redisClient.quit();
}

export async function cacheGet<T>(key: string): Promise<T | undefined> {
  if (!redisClient?.isReady) return undefined;
  try {
    const value = await redisClient.get(key);
    return value === null ? undefined : JSON.parse(value) as T;
  } catch (err) {
    logger.warn({ err }, "Redis cache read failed");
    return undefined;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  if (!redisClient?.isReady) return;
  try {
    await redisClient.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch (err) {
    logger.warn({ err }, "Redis cache write failed");
  }
}

export async function cacheDelete(key: string): Promise<void> {
  if (!redisClient?.isReady) return;
  try {
    await redisClient.del(key);
  } catch (err) {
    logger.warn({ err }, "Redis cache invalidation failed");
  }
}

export async function cacheDeletePrefix(prefix: string): Promise<void> {
  if (!redisClient?.isReady) return;
  try {
    let batch: string[] = [];
    for await (const keys of redisClient.scanIterator({ MATCH: `${prefix}*`, COUNT: 250 })) {
      batch.push(...keys);
      if (batch.length === 250) {
        await redisClient.sendCommand(["DEL", ...batch]);
        batch = [];
      }
    }
    if (batch.length) await redisClient.sendCommand(["DEL", ...batch]);
  } catch (err) {
    logger.warn({ err }, "Redis cache prefix invalidation failed");
  }
}
