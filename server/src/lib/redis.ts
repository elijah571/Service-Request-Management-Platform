import { createClient } from 'redis';
import { env } from '../config/env';
import { logger } from './logger';

// Needs node-redis v5: scanIterator yields arrays of keys (v4 yields one key at a time).

/** Bump the version when a cached shape changes. Old entries are then never read and expire on their TTL. */
const ROOT = 'cache:v1';
const KEY_PREFIX = `${ROOT}:k:`; // plain keys
const NS_PREFIX = `${ROOT}:n:`; // namespaced keys
const NS_VERSION_PREFIX = `${ROOT}:nsver:`; // one version key per namespace

export const redisClient = env.REDIS_URL
  ? createClient({
      url: env.REDIS_URL,
      // While disconnected, reject at once instead of queueing commands.
      disableOfflineQueue: true,
      socket: {
        connectTimeout: env.REDIS_CONNECT_WAIT_MS,
        // Never give up. Capped exponential backoff with jitter.
        reconnectStrategy: (retries) => {
          if (retries === env.REDIS_ALERT_AFTER_RETRIES) {
            logger.error({ retries }, 'Redis still unreachable; cache disabled until it recovers');
          }
          return Math.min(100 * 2 ** retries, 10_000) + Math.floor(Math.random() * 250);
        },
      },
    })
  : null;

type RedisClient = NonNullable<typeof redisClient>;

redisClient?.on('error', (err) => logger.warn(redisErrorContext(err), 'Redis connection error'));
redisClient?.on('ready', () => logger.info({}, 'Redis ready'));

/** Plain key, or a key inside a namespace that can be invalidated in one call. */
export type CacheKey = string | { ns: string; id: string };

/** Checks and restores the type on read, e.g. (v) => UserSchema.parse(v). Throw if invalid. */
export type Validator<T> = (value: unknown) => T;

/** Wire these into your metrics (Prometheus, etc.). */
export const cacheStats = { hits: 0, misses: 0, errors: 0 };

// ---------- lifecycle ----------

export async function connectRedis(): Promise<void> {
  if (!redisClient || redisClient.isOpen) return;
  // connect() keeps retrying until Redis is up, so it must never block or crash boot.
  const connecting = redisClient.connect().catch((err: unknown) => {
    logger.error(redisErrorContext(err), 'Redis connect failed');
  });
  try {
    await withTimeout(connecting, env.REDIS_CONNECT_WAIT_MS);
  } catch {
    logger.warn({}, 'Redis not ready at startup; running without cache until it connects');
  }
}

export async function disconnectRedis(): Promise<void> {
  if (!redisClient?.isOpen) return;
  try {
    if (redisClient.isReady) await withTimeout(redisClient.close(), 2_000);
    else redisClient.destroy();
  } catch {
    redisClient.destroy();
  }
}

// ---------- public API ----------

/**
 * Invalidates every key in a namespace in O(1): give it a new version.
 * Old entries are never read again and expire on their TTL.
 * If Redis is down, nothing changes; the TTL is the safety net for staleness.
 */
export async function cacheInvalidateNamespace(ns: string): Promise<void> {
  await run(
    'namespace invalidation',
    { ns },
    env.REDIS_WRITE_TIMEOUT_MS,
    async (client) => {
      await client.set(NS_VERSION_PREFIX + ns, newVersion());
    },
    'error'
  );
}

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Read-through cache. Concurrent misses for the same key in this process share one load().
 * The key is resolved once, before load(). If the namespace is invalidated while loading,
 * the write lands on the old version and is never read, so stale data can't slip in.
 */
export async function cacheGetOrSet<T>(
  key: CacheKey,
  ttlSeconds: number,
  load: () => Promise<T>,
  validate?: Validator<T>
): Promise<T> {
  const flightKey = typeof key === 'string' ? `k:${key}` : `n:${key.ns}:${key.id}`;
  const pending = inFlight.get(flightKey);
  if (pending) return pending as Promise<T>;

  const promise = (async () => {
    const hit = await run('read', { key }, env.REDIS_READ_TIMEOUT_MS, async (client) => {
      const fullKey = await resolveKey(client, key);
      return { fullKey, value: await readValue(client, fullKey, validate) };
    });
    if (hit?.value !== undefined) return hit.value;

    const value = await load();
    if (hit) {
      await run('write', { key: hit.fullKey }, env.REDIS_WRITE_TIMEOUT_MS, (client) =>
        writeValue(client, hit.fullKey, value, ttlSeconds)
      );
    }
    return value;
  })().finally(() => inFlight.delete(flightKey));

  inFlight.set(flightKey, promise);
  return promise;
}

// ---------- internals ----------

/** Runs one cache operation. Never throws: on any error or timeout it logs and returns undefined. */
async function run<R>(
  op: string,
  context: Record<string, unknown>,
  timeoutMs: number,
  fn: (client: RedisClient) => Promise<R>,
  level: 'warn' | 'error' = 'warn'
): Promise<R | undefined> {
  const client = redisClient?.isReady ? redisClient : undefined;
  if (!client) return undefined;
  try {
    return await withTimeout(fn(client), timeoutMs);
  } catch (err) {
    cacheStats.errors++;
    logger[level]({ ...redisErrorContext(err), ...context }, `Redis cache ${op} failed`);
    return undefined;
  }
}

async function resolveKey(client: RedisClient, key: CacheKey): Promise<string> {
  if (typeof key === 'string') return KEY_PREFIX + key;

  const versionKey = NS_VERSION_PREFIX + key.ns;
  let version = await client.get(versionKey);
  if (version === null) {
    // Unique value, not a counter: if the version key is ever evicted, a fresh one can't collide with old entries.
    await client.set(versionKey, newVersion(), { condition: 'NX' });
    version = await client.get(versionKey);
    if (version === null) throw new Error(`Namespace version missing for "${key.ns}"`);
  }
  return `${NS_PREFIX}${key.ns}:${version}:${key.id}`;
}

async function readValue<T>(
  client: RedisClient,
  fullKey: string,
  validate?: Validator<T>
): Promise<T | undefined> {
  const raw = await client.get(fullKey);
  if (raw === null) {
    cacheStats.misses++;
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const value = validate ? validate(parsed) : (parsed as T);
    cacheStats.hits++;
    return value;
  } catch (err) {
    // Corrupt or old-shape entry: drop it so the next read is a clean miss.
    logger.warn({ err, key: fullKey }, 'Discarding unreadable cache entry');
    cacheStats.misses++;
    await client.unlink(fullKey);
    return undefined;
  }
}

async function writeValue(
  client: RedisClient,
  fullKey: string,
  value: unknown,
  ttlSeconds: number
): Promise<void> {
  const ttl = Math.ceil(ttlSeconds);
  if (!(ttl > 0)) {
    logger.error({ key: fullKey, ttlSeconds }, 'Invalid cache TTL; not caching');
    return;
  }
  const payload = serialize(value);
  if (payload === undefined) return; // undefined and functions can't be cached
  await client.set(fullKey, payload, { expiration: { type: 'EX', value: ttl } });
}

// Redis errors can include the connection URL, which may contain credentials.
// Log only stable metadata; never serialize the raw error message or stack.
function redisErrorContext(err: unknown): Record<string, unknown> {
  if (typeof err !== 'object' || err === null) return { error: 'RedisError' };
  const candidate = err as { name?: unknown; code?: unknown };
  return {
    error: typeof candidate.name === 'string' ? candidate.name : 'RedisError',
    ...(typeof candidate.code === 'string' ? { code: candidate.code } : {}),
  };
}

/** JSON, but BigInt becomes a string instead of throwing. Dates also become strings; restore both in your validator. */
function serialize(value: unknown): string | undefined {
  return JSON.stringify(value, (_key, v: unknown) => (typeof v === 'bigint' ? v.toString() : v));
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  if (!Number.isFinite(ms)) return promise;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Redis operation timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function newVersion(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
