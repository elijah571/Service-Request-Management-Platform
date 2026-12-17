import { z } from "zod";
import { emailField, nameField, passwordField } from "../../utils/fields";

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

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
