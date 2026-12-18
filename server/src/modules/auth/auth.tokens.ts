import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { AppError } from "../../utils/AppError";
import { logger } from "../../lib/logger";

const DAY_MS = 24 * 60 * 60 * 1000;
const refreshTtlMs = env.REFRESH_TOKEN_TTL_DAYS * DAY_MS;
const absoluteTtlMs = env.REFRESH_TOKEN_ABSOLUTE_TTL_DAYS * DAY_MS;

// Thrown when the atomic rotation gate loses a race (the token was used by a
// concurrent request). Handled as reuse detection.
class TokenRaceError extends Error {}

/**
 * Every refresh failure returns the SAME opaque 401. Distinct messages (reuse vs
 * expired vs unknown) would let an attacker probe the state of a stolen token, so
 * the real reason is logged server-side only.
 */
function invalidSession(reason: string, context: Record<string, unknown> = {}): AppError {
  logger.warn({ reason, ...context }, "Refresh rejected");
  return AppError.unauthorized("Invalid session");
}

// Only a keyed HMAC of the token is ever stored — never the token itself. Keying
// with the server secret means a database-only leak yields hashes that cannot be
// checked (or reversed) without the secret, unlike a plain digest.
function hashToken(raw: string): string {
  return createHmac("sha256", env.JWT_SECRET).update(`refresh:${raw}`).digest("hex");
}

function generateRawToken(): string {
  return randomBytes(32).toString("base64url");
}

// The per-token expiry never outlives the family's hard ceiling.
function tokenExpiry(now: number, familyExpiresAt: Date): Date {
  return new Date(Math.min(now + refreshTtlMs, familyExpiresAt.getTime()));
}

// Starts a brand new token family (one per sign-in) and returns the raw token.
export async function createSession(userId: string): Promise<string> {
  await pruneExpired(userId);
  const raw = generateRawToken();
  const now = Date.now();
  const familyExpiresAt = new Date(now + absoluteTtlMs);
  await prisma.refreshToken.create({
    data: {
      userId,
      familyId: randomUUID(),
      tokenHash: hashToken(raw),
      expiresAt: tokenExpiry(now, familyExpiresAt),
      familyExpiresAt,
    },
  });
  return raw;
}

/**
 * Rotates a refresh token. Each token works exactly once.
 *
 * - Unknown token → 401.
 * - Already-revoked token coming back → reuse: revoke the whole family, 401.
 *   The revocation is committed before the 401 is thrown.
 * - Expired token → 401.
 * - Otherwise: atomically revoke the old token (guarded by `revokedAt IS NULL`)
 *   and issue a replacement in the same family and transaction. If two requests
 *   present the same token, only one passes the gate; the other is treated as
 *   reuse.
 */
export async function rotateSession(
  rawToken: string,
): Promise<{ userId: string; raw: string }> {
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: { user: { select: { deletedAt: true } } },
  });
  if (!existing) throw invalidSession("unknown token");
  if (existing.user.deletedAt) {
    await revokeFamily(existing.familyId);
    throw invalidSession("account unavailable", { userId: existing.userId });
  }

  const now = Date.now();
  if (existing.revokedAt) {
    // A revoked token presented again means the real token was already rotated:
    // treat as theft and burn the entire family.
    await revokeFamily(existing.familyId);
    throw invalidSession("reuse detected", { familyId: existing.familyId });
  }
  // Hard family ceiling: once reached, no rotation can extend the session.
  if (!existing.familyExpiresAt || existing.familyExpiresAt.getTime() <= now) {
    await revokeFamily(existing.familyId);
    throw invalidSession("family lifetime reached", { familyId: existing.familyId });
  }
  if (existing.expiresAt.getTime() <= now) {
    throw invalidSession("token expired", { familyId: existing.familyId });
  }

  const raw = generateRawToken();
  const newHash = hashToken(raw);
  const familyExpiresAt = existing.familyExpiresAt;

  try {
    await prisma.$transaction(async (tx) => {
      // Atomic gate: only one request can flip revokedAt from null.
      const gate = await tx.refreshToken.updateMany({
        where: { id: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (gate.count === 0) throw new TokenRaceError();

      const created = await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          familyId: existing.familyId,
          tokenHash: newHash,
          // Carry the family ceiling forward unchanged; cap the per-token expiry to it.
          expiresAt: tokenExpiry(now, familyExpiresAt),
          familyExpiresAt,
        },
      });
      await tx.refreshToken.update({
        where: { id: existing.id },
        data: { replacedById: created.id },
      });
    });
  } catch (err) {
    if (err instanceof TokenRaceError) {
      await revokeFamily(existing.familyId);
      throw invalidSession("concurrent reuse", { familyId: existing.familyId });
    }
    throw err;
  }

  return { userId: existing.userId, raw };
}

// Revokes every still-active token in a family (logout, reuse detection).
export async function revokeFamily(familyId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { familyId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// Revokes all of a user's sessions (password reset/change, account deletion).
export async function revokeAllForUser(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// Logout: revoke the whole family the presented token belongs to. Missing or
// unknown tokens are ignored so logout is idempotent.
export async function revokeSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const existing = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
  });
  if (existing) await revokeFamily(existing.familyId);
}

// A user's expired tokens are cleared on sign-in to keep the table small.
async function pruneExpired(userId: string): Promise<void> {
  await prisma.refreshToken.deleteMany({
    where: { userId, expiresAt: { lt: new Date() } },
  });
}
