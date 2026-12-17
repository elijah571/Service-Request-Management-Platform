import type { CookieOptions, Request, Response } from "express";
import { env } from "../config/env";
import { parseDurationMs } from "../utils/duration";

export const ACCESS_COOKIE = "srm_access";
export const REFRESH_COOKIE = "srm_refresh";

// The refresh cookie is scoped to the auth routes only, so the long-lived token
// travels on as few requests as possible.
const REFRESH_COOKIE_PATH = "/api/v1/auth";

// Secure everywhere except local development. Tests read Set-Cookie and send the
// Cookie header back themselves, so Secure does not get in their way.
const secure = !env.isDevelopment;

const accessMaxAge = parseDurationMs(env.ACCESS_TOKEN_TTL);
const refreshMaxAge = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

function baseOptions(path: string, maxAge: number): CookieOptions {
  return {
    httpOnly: true,
    secure,
    sameSite: "strict",
    path,
    maxAge,
  };
}

export function setAccessCookie(res: Response, token: string): void {
  res.cookie(ACCESS_COOKIE, token, baseOptions("/", accessMaxAge));
}

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, baseOptions(REFRESH_COOKIE_PATH, refreshMaxAge));
}

export function clearAuthCookies(res: Response): void {
  // Clearing must use the same path/flags the cookie was set with.
  res.clearCookie(ACCESS_COOKIE, { ...baseOptions("/", 0), maxAge: undefined });
  res.clearCookie(REFRESH_COOKIE, {
    ...baseOptions(REFRESH_COOKIE_PATH, 0),
    maxAge: undefined,
  });
}

export function getAccessToken(req: Request): string | undefined {
  return req.cookies?.[ACCESS_COOKIE];
}

export function getRefreshToken(req: Request): string | undefined {
  return req.cookies?.[REFRESH_COOKIE];
}
