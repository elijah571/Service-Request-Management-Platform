import { createHash, randomBytes, randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { AppError } from "../../utils/AppError";

const refreshTtlMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

// Thrown when the atomic rotation gate loses a race (the token was used by a
// concurrent request). Handled as reuse detection.
class TokenRaceError extends Error {}

// Only the SHA-256 hash is ever stored, like a password. The raw token lives
// only in the httpOnly cookie.
function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function generateRawToken(): string {
  return randomBytes(32).toString("base64url");
}

// Starts a brand new token family (one per sign-in) and returns the raw token.
export async function createSession(userId: string): Promise<string> {
  await pruneExpired(userId);
  const raw = generateRawToken();
  await prisma.refreshToken.create({
    data: {
      userId,
      familyId: randomUUID(),
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + refreshTtlMs),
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
  if (!existing) throw AppError.unauthorized("Invalid refresh token");
  if (existing.user.deletedAt) {
    await revokeFamily(existing.familyId);
    throw AppError.unauthorized("Account is unavailable");
  }

  const now = Date.now();
  if (existing.revokedAt) {
    await revokeFamily(existing.familyId);
    throw AppError.unauthorized("Refresh token reuse detected");
  }
  if (existing.expiresAt.getTime() <= now) {
    throw AppError.unauthorized("Refresh token expired");
  }

  const raw = generateRawToken();
  const newHash = hashToken(raw);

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
          expiresAt: new Date(now + refreshTtlMs),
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
      throw AppError.unauthorized("Refresh token reuse detected");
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
