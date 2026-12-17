import { z } from "zod";
import { emailField, nameField, passwordField } from "../../utils/fields";

const codeField = z.string().regex(/^\d{6}$/, "Enter the 6-digit code");

export const registerSchema = z.strictObject({
  name: nameField,
  email: emailField,
  password: passwordField,
});

export const loginSchema = z.strictObject({
  email: emailField,
  // Only presence matters on login; the stored hash decides validity.
  password: z.string().min(1, "Password is required"),
});

export const verifyEmailSchema = z.strictObject({ email: emailField, code: codeField });
export const resendEmailSchema = z.strictObject({ email: emailField });

export const forgotPasswordSchema = z.strictObject({ email: emailField });
export const verifyResetCodeSchema = z.strictObject({ email: emailField, code: codeField });
export const resetPasswordSchema = z.strictObject({
  resetToken: z.string().min(1),
  password: passwordField,
});

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: passwordField,
});

export const deleteAccountSchema = z.strictObject({
  password: z.string().min(1, "Enter your password"),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendEmailInput = z.infer<typeof resendEmailSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type VerifyResetCodeInput = z.infer<typeof verifyResetCodeSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
