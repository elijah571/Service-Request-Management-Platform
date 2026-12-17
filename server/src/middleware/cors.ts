import type { RequestHandler } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

/**
 * Minimal credentialed CORS for the allowlisted origins. In production the SPA
 * and API are same-origin (via the Vercel rewrite), so this mainly serves local
 * development and direct API tools. Only allowlisted origins are reflected, and
 * credentials are allowed so cookies work.
 */
export const cors: RequestHandler = (req, res, next) => {
  const origin = req.get("origin");
  res.setHeader("Vary", "Origin");

  if (origin && !env.corsOrigins.includes(origin)) {
    throw AppError.forbiddenOrigin();
  }

  if (origin && env.corsOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PATCH,DELETE,OPTIONS",
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type,Idempotency-Key",
    );
  }

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  next();
};
