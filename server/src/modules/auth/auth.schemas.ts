import { z } from "zod";
import { MAX_PASSWORD_BYTES } from "../../lib/password";

// Email is trimmed and lowercased so it stores and compares consistently.
const emailField = z.string().trim().toLowerCase().email().max(255);

// bcrypt only uses the first 72 bytes, so a longer password would silently lose
// characters. Reject it instead (measured in bytes, not characters).
const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine(
    (v) => Buffer.byteLength(v, "utf8") <= MAX_PASSWORD_BYTES,
    `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
  );

export const registerSchema = z
  .strictObject({
    name: z.string().trim().min(1, "Name is required").max(120),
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
