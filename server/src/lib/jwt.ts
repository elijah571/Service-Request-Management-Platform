import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

// The access token carries only the user id in `sub`. The role is always loaded
// from the database, never trusted from the token (ARCHITECTURE.md section 10).
export function signAccessToken(userId: string): string {
  const options: jwt.SignOptions = {
    subject: userId,
    algorithm: "HS256",
    // env value validated as a duration string (e.g. "15m").
    expiresIn: env.ACCESS_TOKEN_TTL as unknown as number,
  };
  return jwt.sign({}, env.JWT_SECRET, options);
}

export function verifyAccessToken(token: string): { sub: string } {
  let decoded: string | jwt.JwtPayload;
  try {
    // Pin the algorithm so a token forged with "alg": "none" is rejected.
    decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    throw AppError.unauthorized("Invalid or expired token");
  }
  if (typeof decoded === "string" || !decoded.sub) {
    throw AppError.unauthorized("Invalid token");
  }
  return { sub: decoded.sub };
}
