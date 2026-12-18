import type { RequestHandler } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

// Production must terminate TLS at the edge and forward the original scheme
// through a correctly configured TRUST_PROXY setting.
export const httpsOnly: RequestHandler = (req, _res, next) => {
  // Load balancers may probe these low-information endpoints over the private
  // service network before routing user traffic.
  if (req.path === "/api/health" || req.path === "/api/ready") return next();
  if (!env.isProduction || req.secure) return next();
  throw AppError.httpsRequired();
};
