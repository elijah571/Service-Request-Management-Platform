// Stable, machine-readable error codes. These are part of the API contract
// (ARCHITECTURE.md section 9.3) and are matched by the client.
export type ErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_ASSIGNEE"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "FORBIDDEN_ORIGIN"
  | "NOT_FOUND"
  | "EMAIL_TAKEN"
  | "INVALID_STATUS_TRANSITION"
  | "VERSION_CONFLICT"
  | "REQUEST_FINALIZED"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "SERVICE_UNAVAILABLE";

export interface ErrorDetail {
  field?: string;
  message: string;
}

/**
 * Application error carrying an HTTP status, a stable code and optional field
 * details. Services and middleware throw these; the central error handler turns
 * them into the one JSON error shape.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: ErrorDetail[];
  // Marks errors that are safe to describe to the client. Everything else is
  // reported as a generic 500.
  readonly expose = true;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: ErrorDetail[],
  ) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, AppError);
  }

  static badRequest(code: ErrorCode, message: string, details?: ErrorDetail[]) {
    return new AppError(400, code, message, details);
  }

  static validation(message: string, details?: ErrorDetail[]) {
    return new AppError(400, "VALIDATION_ERROR", message, details);
  }

  static invalidAssignee(message = "The assignee must be an agent or admin") {
    return new AppError(400, "INVALID_ASSIGNEE", message);
  }

  static unauthorized(message = "Authentication required") {
    return new AppError(401, "UNAUTHORIZED", message);
  }

  static forbidden(message = "You do not have access to this resource") {
    return new AppError(403, "FORBIDDEN", message);
  }

  static forbiddenOrigin(message = "Request origin is not allowed") {
    return new AppError(403, "FORBIDDEN_ORIGIN", message);
  }

  static notFound(message = "Resource not found") {
    return new AppError(404, "NOT_FOUND", message);
  }

  static emailTaken(message = "An account with this email already exists") {
    return new AppError(409, "EMAIL_TAKEN", message);
  }

  static invalidTransition(message = "That status change is not allowed") {
    return new AppError(409, "INVALID_STATUS_TRANSITION", message);
  }

  static versionConflict(
    message = "This request was changed by someone else. Reload to see the latest.",
  ) {
    return new AppError(409, "VERSION_CONFLICT", message);
  }

  static requestFinalized(message = "This request is closed or cancelled") {
    return new AppError(409, "REQUEST_FINALIZED", message);
  }

  static rateLimited(message = "Too many requests, please try again later") {
    return new AppError(429, "RATE_LIMITED", message);
  }

  static serviceUnavailable(message = "Service temporarily unavailable") {
    return new AppError(503, "SERVICE_UNAVAILABLE", message);
  }
}
