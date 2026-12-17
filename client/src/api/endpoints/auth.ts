import { request } from "../client";
import type { User } from "../types";

export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    request<{ email: string; verificationRequired: true }>("/auth/register", {
      method: "POST",
      body,
    }),
  verifyEmail: (body: { email: string; code: string }) =>
    request<User>("/auth/email/verify", { method: "POST", body }),
  resendEmail: (body: { email: string }) =>
    request<null>("/auth/email/resend", { method: "POST", body }),
  login: (body: { email: string; password: string }) =>
    request<User>("/auth/login", { method: "POST", body }),
  logout: () => request<null>("/auth/logout", { method: "POST" }),
  me: () => request<User>("/auth/me"),

  forgotPassword: (body: { email: string }) =>
    request<null>("/auth/password/forgot", { method: "POST", body }),
  verifyResetCode: (body: { email: string; code: string }) =>
    request<{ resetToken: string }>("/auth/password/verify-code", {
      method: "POST",
      body,
    }),
  resetPassword: (body: { resetToken: string; password: string }) =>
    request<null>("/auth/password/reset", { method: "POST", body }),
  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    request<null>("/auth/password", { method: "PATCH", body }),
  deleteAccount: (body: { password: string }) =>
    request<null>("/auth/account", { method: "DELETE", body }),
};
