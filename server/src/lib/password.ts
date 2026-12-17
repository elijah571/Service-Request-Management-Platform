import bcrypt from "bcryptjs";
import { env } from "../config/env";

// bcrypt only considers the first 72 bytes of input. Inputs are rejected above
// that at the schema layer; this is the shared limit constant.
export const MAX_PASSWORD_BYTES = 72;
const BCRYPT_COST = env.BCRYPT_COST;

export function passwordByteLength(plain: string): number {
  return Buffer.byteLength(plain, "utf8");
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

// A real bcrypt hash compared against when an email is unknown, so a failed
// login takes the same time whether or not the account exists (anti-enumeration).
export const DUMMY_PASSWORD_HASH = bcrypt.hashSync(
  "dummy-password-for-constant-time-login",
  BCRYPT_COST,
);
