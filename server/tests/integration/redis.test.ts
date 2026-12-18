import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Exercises the real cache module against a live Redis. The rest of the suite
 * runs with REDIS_URL unset (cache is a no-op), so we enable Redis for this file
 * only: set the URL, reset the module registry, then dynamically import so the
 * client is built from the new env. If Redis is unreachable the whole suite
 * skips rather than failing, keeping `npm test` green without a broker.
 */

type CacheModule = typeof import("../../src/lib/redis");

let cache: CacheModule;
let enabled = false;
const namespaces = new Set<string>();

// A fresh namespace per test keeps cases isolated and makes cleanup targeted.
function ns(name: string): string {
  const value = `test:cache:${name}`;
  namespaces.add(value);
  return value;
}

beforeAll(async () => {
  process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6379";
  vi.resetModules();
  cache = await import("../../src/lib/redis");
  try {
    await cache.connectRedis();
    enabled = Boolean(cache.redisClient?.isReady);
  } catch {
    enabled = false;
  }
});

afterAll(async () => {
  const client = cache?.redisClient;
  if (client?.isReady) {
    for (const value of namespaces) {
      await client.unlink(`cache:v1:nsver:${value}`).catch(() => {});
      for await (const keys of client.scanIterator({ MATCH: `cache:v1:n:${value}:*`, COUNT: 100 })) {
        if (keys.length) await client.unlink(keys).catch(() => {});
      }
    }
  }
  await cache?.disconnectRedis();
  delete process.env.REDIS_URL;
});

describe("cache module", () => {
  it("loads on a miss, then serves the cached value without reloading", async (ctx) => {
    if (!enabled) return ctx.skip();
    const key = { ns: ns("read-through"), id: "1" };
    let loads = 0;
    const load = async () => {
      loads++;
      return { value: 42 };
    };

    expect(await cache.cacheGetOrSet(key, 60, load)).toEqual({ value: 42 });
    expect(await cache.cacheGetOrSet(key, 60, load)).toEqual({ value: 42 });
    expect(loads).toBe(1);
  });

  it("collapses concurrent misses for the same key into one load", async (ctx) => {
    if (!enabled) return ctx.skip();
    const key = { ns: ns("stampede"), id: "1" };
    let loads = 0;
    const load = async () => {
      loads++;
      await new Promise((r) => setTimeout(r, 20));
      return loads;
    };

    const [a, b, c] = await Promise.all([
      cache.cacheGetOrSet(key, 60, load),
      cache.cacheGetOrSet(key, 60, load),
      cache.cacheGetOrSet(key, 60, load),
    ]);
    expect(loads).toBe(1);
    expect([a, b, c]).toEqual([1, 1, 1]);
  });

  it("reloads after the namespace is invalidated", async (ctx) => {
    if (!enabled) return ctx.skip();
    const namespace = ns("invalidate");
    let loads = 0;
    const load = async () => ++loads;

    expect(await cache.cacheGetOrSet({ ns: namespace, id: "1" }, 60, load)).toBe(1);
    await cache.cacheInvalidateNamespace(namespace);
    expect(await cache.cacheGetOrSet({ ns: namespace, id: "1" }, 60, load)).toBe(2);
    expect(loads).toBe(2);
  });

  it("discards an entry the validator rejects and reloads", async (ctx) => {
    if (!enabled) return ctx.skip();
    const key = { ns: ns("corrupt"), id: "1" };
    let loads = 0;
    const load = async () => ({ shape: ++loads });

    // First call caches a value with no validation.
    await cache.cacheGetOrSet(key, 60, load);
    // Second call's validator throws, so the stored entry is treated as corrupt,
    // dropped, and the loader runs again.
    const strict = () => {
      throw new Error("shape mismatch");
    };
    const result = await cache.cacheGetOrSet(key, 60, load, strict as never);
    expect(result).toEqual({ shape: 2 });
    expect(loads).toBe(2);
  });

  it("round-trips a value through a validator", async (ctx) => {
    if (!enabled) return ctx.skip();
    const key = { ns: ns("validator"), id: "1" };
    const iso = "2026-01-02T03:04:05.000Z";
    const load = async () => ({ when: new Date(iso) });
    const revive = (v: unknown) => {
      const raw = v as { when: string };
      return { when: new Date(raw.when) };
    };

    // Miss: load() returns a real Date; the hit path reads a string and revives it.
    await cache.cacheGetOrSet(key, 60, load, revive);
    const hit = await cache.cacheGetOrSet(key, 60, load, revive);
    expect(hit.when).toBeInstanceOf(Date);
    expect(hit.when.toISOString()).toBe(iso);
  });

  it("serializes BigInt as a string instead of throwing", async (ctx) => {
    if (!enabled) return ctx.skip();
    const key = { ns: ns("bigint"), id: "1" };
    const load = async () => ({ total: 9007199254740993n });
    const hit = await cache.cacheGetOrSet<{ total: unknown }>(key, 60, load);
    // First call returns the loaded value verbatim; read it back fresh to see the wire shape.
    expect(hit.total).toBe(9007199254740993n);
    const reread = await cache.cacheGetOrSet<{ total: unknown }>(key, 60, async () => ({ total: 0n }));
    expect(reread.total).toBe("9007199254740993");
  });
});
