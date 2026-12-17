import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, type ErrorDetail, type ErrorDetails } from "../utils/AppError";
import { logger } from "../lib/logger";

interface ErrorBody {
  error: {
    code: string;
    message: string;
    details?: ErrorDetails;
  };
}

function body(
  code: string,
  message: string,
  details?: ErrorDetails,
): ErrorBody {
  return { error: { code, message, ...(details ? { details } : {}) } };
}

// 404 for any route that did not match. Placed after all routers.
export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json(body("NOT_FOUND", "Resource not found"));
};

/**
 * Central error handler. Every thrown error (including async ones, which
 * Express 5 forwards automatically) ends up here and becomes the single JSON
 * error shape. Internal details are logged, never returned.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // Request logger attaches `req.log`; fall back to the module logger.
  const log = (req as { log?: typeof logger }).log ?? logger;

  if (err instanceof AppError) {
    if (err.statusCode >= 500) log.error({ err }, err.message);
    res.status(err.statusCode).json(body(err.code, err.message, err.details));
    return;
  }

  if (err instanceof ZodError) {
    const details: ErrorDetail[] = err.issues.map((i) => ({
      field: i.path.join(".") || undefined,
      message: i.message,
    }));
    res.status(400).json(body("VALIDATION_ERROR", "Validation failed", details));
    return;
  }

  // express.json() raises these for malformed or oversized bodies.
  const e = err as { type?: string; status?: number; statusCode?: number };
  if (e.type === "entity.too.large") {
    res.status(413).json(body("VALIDATION_ERROR", "Request body is too large"));
    return;
  }
  if (e.type === "entity.parse.failed") {
    res.status(400).json(body("VALIDATION_ERROR", "Request body is not valid JSON"));
    return;
  }

  // Anything else is unexpected: log the detail, return a generic message.
  log.error({ err }, "Unhandled error");
  res
    .status(500)
    .json(body("INTERNAL_ERROR", "An unexpected error occurred"));
};
