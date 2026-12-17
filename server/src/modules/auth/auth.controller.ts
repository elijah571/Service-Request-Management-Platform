import type { Request, Response } from "express";
import * as authService from "./auth.service";
import { validatedBody } from "../../middleware/validate";
import { requireUser } from "../../middleware/authenticate";
import { serializeUser } from "../../utils/serialize";
import {
  setAccessCookie,
  setRefreshCookie,
  clearAuthCookies,
  getRefreshToken,
} from "../../lib/cookies";
import type { RegisterInput, LoginInput } from "./auth.schemas";

function applySession(res: Response, result: authService.SessionResult) {
  setAccessCookie(res, result.accessToken);
  setRefreshCookie(res, result.refreshToken);
}

export async function register(req: Request, res: Response) {
  const result = await authService.register(validatedBody<RegisterInput>(res));
  applySession(res, result);
  res.status(201).json({ data: result.user });
}

export async function login(req: Request, res: Response) {
  const result = await authService.login(validatedBody<LoginInput>(res));
  applySession(res, result);
  res.status(200).json({ data: result.user });
}

export async function refresh(req: Request, res: Response) {
  const result = await authService.refresh(getRefreshToken(req));
  applySession(res, result);
  res.status(200).json({ data: result.user });
}

export async function logout(req: Request, res: Response) {
  await authService.logout(getRefreshToken(req));
  clearAuthCookies(res);
  res.status(200).json({ data: { success: true } });
}

export function me(_req: Request, res: Response) {
  res.status(200).json({ data: serializeUser(requireUser(res)) });
}
