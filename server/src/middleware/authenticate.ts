import type { RequestHandler, Response } from "express";
import { prisma } from "../lib/prisma";
import { getAccessToken } from "../lib/cookies";
import { verifyAccessToken } from "../lib/jwt";
import { AppError } from "../utils/AppError";
import type { UserRole } from "../generated/prisma/client";

// The authenticated identity carried on res.locals. The role always comes from
// the database, loaded fresh on every request.
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  emailVerified: boolean;
  mustChangePassword: boolean;
  createdAt: Date;
}

/**
 * Reads the access cookie, verifies the JWT (HS256 only) and loads the user from
 * the database. A missing/invalid token, or a user that no longer exists, is
 * rejected with 401. On success the user is attached to res.locals.user.
 */
export const authenticate: RequestHandler = async (req, res, next) => {
  const token = getAccessToken(req);
  if (!token) throw AppError.unauthorized();

  const { sub } = verifyAccessToken(token);

  const user = await prisma.user.findUnique({
    where: { id: sub },
    select: {
      id: true, email: true, name: true, role: true,
      emailVerified: true, mustChangePassword: true, createdAt: true, deletedAt: true,
    },
  });
  if (!user || user.deletedAt) throw AppError.unauthorized();

  res.locals.user = user;
  next();
};

// Reads the authenticated user set by `authenticate`. Throws if absent, which
// would mean a route was wired without the middleware.
export function requireUser(res: Response): AuthUser {
  const user = res.locals.user as AuthUser | undefined;
  if (!user) throw AppError.unauthorized();
  return user;
}
