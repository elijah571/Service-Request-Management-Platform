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

function applySession(res: Response, result: authService.SessionResult) {
  setAccessCookie(res, result.accessToken);
  setRefreshCookie(res, result.refreshToken);
}

export async function register(_req: Request, res: Response) {
  const { email } = await authService.register(validatedBody<RegisterInput>(res));
  res.status(201).json({ data: { email, verificationRequired: true } });
}

export async function verifyEmail(_req: Request, res: Response) {
  const result = await authService.verifyEmail(validatedBody<VerifyEmailInput>(res));
  applySession(res, result);
  res.status(200).json({ data: result.user });
}

export async function resendEmail(_req: Request, res: Response) {
  await authService.resendEmail(validatedBody<ResendEmailInput>(res));
  res.status(202).end();
}

export async function login(_req: Request, res: Response) {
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
  res.status(204).end();
}

export function me(_req: Request, res: Response) {
  res.status(200).json({ data: serializeUser(requireUser(res)) });
}

export async function forgotPassword(_req: Request, res: Response) {
  await authService.forgotPassword(validatedBody<ForgotPasswordInput>(res));
  res.status(202).end();
}

export async function verifyResetCode(_req: Request, res: Response) {
  const data = await authService.verifyResetCode(validatedBody<VerifyResetCodeInput>(res));
  res.status(200).json({ data });
}

export async function resetPassword(_req: Request, res: Response) {
  await authService.resetPassword(validatedBody<ResetPasswordInput>(res));
  clearAuthCookies(res);
  res.status(204).end();
}

export async function changePassword(_req: Request, res: Response) {
  const user = requireUser(res);
  const tokens = await authService.changePassword(user.id, validatedBody<ChangePasswordInput>(res));
  setAccessCookie(res, tokens.accessToken);
  setRefreshCookie(res, tokens.refreshToken);
  res.status(204).end();
}

export async function deleteAccount(_req: Request, res: Response) {
  const user = requireUser(res);
  await authService.deleteAccount(user.id, validatedBody<DeleteAccountInput>(res));
  clearAuthCookies(res);
  res.status(204).end();
}
