import { z } from "zod";
import { MAX_PASSWORD_BYTES } from "../lib/password";

// Shared field validators, reused by auth and users schemas.

// Email is trimmed and lowercased so it stores and compares consistently.
export const emailField = z.string().trim().toLowerCase().email().max(255);

export const nameField = z.string().trim().min(1, "Name is required").max(120);

// bcrypt only uses the first 72 bytes, so a longer password would silently lose
// characters. Reject it instead (measured in bytes, not characters).
export const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine(
    (v) => Buffer.byteLength(v, "utf8") <= MAX_PASSWORD_BYTES,
    `Password must be at most ${MAX_PASSWORD_BYTES} bytes`,
  );
