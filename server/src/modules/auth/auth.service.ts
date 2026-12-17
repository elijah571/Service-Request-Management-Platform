import { randomBytes } from "node:crypto";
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
  sendVerificationCode,
  sendPasswordResetCode,
} from "../../lib/email";
import {
  createSession,
  rotateSession,
  revokeSession,
  revokeAllForUser,
} from "./auth.tokens";
import {
  issueCode,
  verifyCode,
  issueResetToken,
  consumeResetToken,
  type VerifyResult,
} from "./auth.codes";
import type {
  RegisterInput,
  LoginInput,
  VerifyEmailInput,
  ResendEmailInput,
  ForgotPasswordInput,
  VerifyResetCodeInput,
  ResetPasswordInput,
  ChangePasswordInput,
  DeleteAccountInput,
} from "./auth.schemas";

export interface SessionResult {
  user: ReturnType<typeof serializeUser>;
  accessToken: string;
  refreshToken: string;
}

function throwCodeError(r: VerifyResult): never {
  if (r.reason === "expired") throw AppError.codeExpired();
  if (r.reason === "too_many") throw AppError.tooManyAttempts();
  throw AppError.invalidCode(r.attemptsLeft);
}

// Registration creates an unverified CUSTOMER and emails a 6-digit code. No
// session is issued until the email is verified.
export async function register(input: RegisterInput): Promise<{ email: string }> {
  let user;
  try {
    user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: await hashPassword(input.password),
        role: "CUSTOMER",
        emailVerified: false,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw AppError.emailTaken();
    }
    throw err;
  }

  const code = await issueCode(user.id, "EMAIL_VERIFY");
  await sendVerificationCode(user.email, code);
  return { email: user.email };
}

export async function verifyEmail(input: VerifyEmailInput): Promise<SessionResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || user.deletedAt) throw AppError.invalidCode(0);

  if (!user.emailVerified) {
    const result = await verifyCode(user.id, "EMAIL_VERIFY", input.code);
    if (!result.ok) throwCodeError(result);
    await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true } });
  }

  return issueSession({ ...user, emailVerified: true });
}

// Always succeeds (202) to avoid revealing which emails exist.
export async function resendEmail(input: ResendEmailInput): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (user && !user.emailVerified && !user.deletedAt) {
    const code = await issueCode(user.id, "EMAIL_VERIFY");
    await sendVerificationCode(user.email, code);
  }
}

// Same generic error for unknown email and wrong password; a dummy hash equalises
// timing. Unverified accounts are told to verify.
export async function login(input: LoginInput): Promise<SessionResult> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  if (!user || user.deletedAt) {
    await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
    throw AppError.unauthorized("Invalid email or password");
  }

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) throw AppError.unauthorized("Invalid email or password");

  if (!user.emailVerified) throw AppError.emailNotVerified();

  return issueSession(user);
}

export async function refresh(rawToken: string | undefined): Promise<SessionResult> {
  if (!rawToken) throw AppError.unauthorized("Missing refresh token");
  const { userId, raw } = await rotateSession(rawToken);
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || user.deletedAt) throw AppError.unauthorized();
  return { user: serializeUser(user), accessToken: signAccessToken(user.id), refreshToken: raw };
}

export async function logout(rawToken: string | undefined): Promise<void> {
  await revokeSession(rawToken);
}

// Changes the password, signs out all other sessions, and issues a fresh session
// so the current client stays signed in.
export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
): Promise<{ accessToken: string; refreshToken: string }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.unauthorized();

  const ok = await verifyPassword(input.currentPassword, user.passwordHash);
  if (!ok) throw AppError.invalidCurrentPassword();

  const passwordHash = await hashPassword(input.newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, mustChangePassword: false },
    });
    await tx.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  });
  const refreshToken = await createSession(user.id);
  return { accessToken: signAccessToken(user.id), refreshToken };
}

// Always 202.
export async function forgotPassword(input: ForgotPasswordInput): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (user && !user.deletedAt) {
    const code = await issueCode(user.id, "PASSWORD_RESET");
    await sendPasswordResetCode(user.email, code);
  }
}

export async function verifyResetCode(
  input: VerifyResetCodeInput,
): Promise<{ resetToken: string }> {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user || user.deletedAt) throw AppError.invalidCode(0);
  const result = await verifyCode(user.id, "PASSWORD_RESET", input.code);
  if (!result.ok) throwCodeError(result);
  return { resetToken: await issueResetToken(user.id) };
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const userId = await consumeResetToken(input.resetToken);
  if (!userId) throw AppError.resetTokenInvalid();
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(input.password) },
  });
  await revokeAllForUser(userId); // signs out everywhere
}

const DELETABLE_ACTIVE = ["OPEN", "IN_PROGRESS", "ON_HOLD", "RESOLVED"] as const;

// Customers may delete their own account. Past requests are kept but the
// personal data is anonymised, and all sessions end.
export async function deleteAccount(
  userId: string,
  input: DeleteAccountInput,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw AppError.unauthorized();
  if (user.role !== "CUSTOMER") throw AppError.forbidden();

  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) throw AppError.invalidCurrentPassword("That password is incorrect");

  const active = await prisma.serviceRequest.count({
    where: { customerId: userId, status: { in: [...DELETABLE_ACTIVE] } },
  });
  if (active > 0) throw AppError.hasActiveRequests(active);

  await prisma.user.update({
    where: { id: userId },
    data: {
      name: "Deleted user",
      email: `deleted+${userId}@deleted.invalid`,
      passwordHash: await hashPassword(randomBytes(32).toString("hex")),
      emailVerified: false,
      deletedAt: new Date(),
    },
  });
  await revokeAllForUser(userId);
}

async function issueSession(user: {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "AGENT" | "ADMIN";
  emailVerified: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
}): Promise<SessionResult> {
  const refreshToken = await createSession(user.id);
  return { user: serializeUser(user), accessToken: signAccessToken(user.id), refreshToken };
}
