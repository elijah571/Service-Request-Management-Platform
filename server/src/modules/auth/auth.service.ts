import { prisma } from "../../lib/prisma";
import { Prisma } from "../../generated/prisma/client";
import {
  hashPassword,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
} from "../../lib/password";
import { signAccessToken } from "../../lib/jwt";
import { AppError } from "../../utils/AppError";
import { serializeUser } from "../../utils/serialize";
import {
  createSession,
  rotateSession,
  revokeSession,
} from "./auth.tokens";
import type { RegisterInput, LoginInput } from "./auth.schemas";

export interface SessionResult {
  user: ReturnType<typeof serializeUser>;
  accessToken: string;
  refreshToken: string;
}

// Registration always creates a CUSTOMER. The role is never read from input;
// the schema is strict so a "role" field is rejected outright.
export async function register(input: RegisterInput): Promise<SessionResult> {
  let user;
  try {
    user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        role: "CUSTOMER",
      },
    });
  } catch (err) {
    // Unique violation on email → the account already exists. Relying on the
    // constraint makes this race-safe.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      throw AppError.emailTaken();
    }
    throw err;
  }

  return issueSession(user);
}

// Same generic error whether the email is unknown or the password is wrong, and
// a dummy hash is compared when the email is unknown so the timing matches.
export async function login(input: LoginInput): Promise<SessionResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  if (!user) {
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    throw AppError.unauthorized("Invalid email or password");
  }

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    throw AppError.unauthorized("Invalid email or password");
  }

  return issueSession(user);
}

// Rotates the refresh token and issues a new access token.
export async function refresh(
  rawToken: string | undefined,
): Promise<SessionResult> {
  if (!rawToken) throw AppError.unauthorized("Missing refresh token");

  const { userId, raw } = await rotateSession(rawToken);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.unauthorized();

  return {
    user: serializeUser(user),
    accessToken: signAccessToken(user.id),
    refreshToken: raw,
  };
}

export async function logout(rawToken: string | undefined): Promise<void> {
  await revokeSession(rawToken);
}

async function issueSession(user: {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "AGENT" | "ADMIN";
  createdAt: Date;
}): Promise<SessionResult> {
  const refreshToken = await createSession(user.id);
  return {
    user: serializeUser(user),
    accessToken: signAccessToken(user.id),
    refreshToken,
  };
}
