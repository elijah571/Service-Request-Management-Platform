import { createHash, randomBytes, randomInt } from "node:crypto";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import type { VerificationPurpose } from "../../generated/prisma/client";

const CODE_TTL_MS = env.CODE_TTL_MINUTES * 60 * 1000;
const RESET_TTL_MS = env.RESET_TOKEN_TTL_MINUTES * 60 * 1000;
const MAX_ATTEMPTS = env.CODE_MAX_ATTEMPTS;

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function sixDigits(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

// Issues a fresh 6-digit code for a purpose, invalidating earlier unconsumed
// codes of the same purpose. Returns the raw code (to email).
export async function issueCode(
  userId: string,
  purpose: Extract<VerificationPurpose, "EMAIL_VERIFY" | "PASSWORD_RESET">,
): Promise<string> {
  const code = sixDigits();
  await prisma.$transaction([
    prisma.verificationCode.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    }),
    prisma.verificationCode.create({
      data: { userId, purpose, codeHash: hash(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) },
    }),
  ]);
  return code;
}

export interface VerifyResult {
  ok: boolean;
  reason?: "invalid" | "expired" | "too_many";
  attemptsLeft: number;
}

// Checks a submitted code, counting attempts. On success the code is consumed.
export async function verifyCode(
  userId: string,
  purpose: VerificationPurpose,
  input: string,
): Promise<VerifyResult> {
  // A bounded retry handles a concurrent attempt changing the row between the
  // read and conditional write. The database predicate is the concurrency gate.
  for (let retry = 0; retry < 3; retry += 1) {
    const code = await prisma.verificationCode.findFirst({
      where: { userId, purpose, consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!code) return { ok: false, reason: "invalid", attemptsLeft: 0 };

    const now = new Date();
    if (code.expiresAt <= now) return { ok: false, reason: "expired", attemptsLeft: 0 };
    if (code.attempts >= MAX_ATTEMPTS) return { ok: false, reason: "too_many", attemptsLeft: 0 };

    if (code.codeHash === hash(input)) {
      const consumed = await prisma.verificationCode.updateMany({
        where: {
          id: code.id,
          codeHash: hash(input),
          attempts: code.attempts,
          consumedAt: null,
          expiresAt: { gt: now },
        },
        data: { consumedAt: now },
      });
      if (consumed.count === 1) return { ok: true, attemptsLeft: MAX_ATTEMPTS };
      continue;
    }

    const incremented = await prisma.verificationCode.updateMany({
      where: {
        id: code.id,
        AND: [
          { attempts: code.attempts },
          { attempts: { lt: MAX_ATTEMPTS } },
        ],
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { attempts: { increment: 1 } },
    });
    if (incremented.count === 1) {
      const attempts = code.attempts + 1;
      return {
        ok: false,
        reason: attempts >= MAX_ATTEMPTS ? "too_many" : "invalid",
        attemptsLeft: Math.max(0, MAX_ATTEMPTS - attempts),
      };
    }
  }

  // Concurrent attempts exhausted the retry budget; fail closed.
  return { ok: false, reason: "too_many", attemptsLeft: 0 };
}

// Single-use, short-lived opaque token issued after a reset code is verified.
export async function issueResetToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await prisma.verificationCode.create({
    data: { userId, purpose: "RESET_TOKEN", codeHash: hash(token), expiresAt: new Date(Date.now() + RESET_TTL_MS) },
  });
  return token;
}

// Consumes a reset token, returning the user id, or null if invalid/expired/used.
export async function consumeResetToken(rawToken: string): Promise<string | null> {
  const row = await prisma.verificationCode.findFirst({
    where: { purpose: "RESET_TOKEN", codeHash: hash(rawToken), consumedAt: null },
  });
  if (!row || row.expiresAt.getTime() <= Date.now()) return null;
  const updated = await prisma.verificationCode.updateMany({
    where: { id: row.id, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });
  if (updated.count === 0) return null; // lost a concurrent race
  return row.userId;
}
