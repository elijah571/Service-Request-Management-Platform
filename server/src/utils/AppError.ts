export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_ASSIGNEE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'FORBIDDEN_ORIGIN'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'CATEGORY_NAME_TAKEN'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'EMAIL_NOT_VERIFIED'
  | 'INVALID_CODE'
  | 'CODE_EXPIRED'
  | 'RESET_TOKEN_INVALID'
  | 'INVALID_CURRENT_PASSWORD'
  | 'HAS_ACTIVE_REQUESTS'
  | 'INVALID_STATUS_TRANSITION'
  | 'VERSION_CONFLICT'
  | 'REQUEST_FINALIZED'
  | 'RATE_LIMITED'
  | 'TOO_MANY_ATTEMPTS'
  | 'INTERNAL_ERROR'
  | 'SERVICE_UNAVAILABLE'
  | 'HTTPS_REQUIRED';

export interface ErrorDetail {
  field?: string;
  message: string;
}

// `details` is an array of field errors for VALIDATION_ERROR, or a small object
// for codes that carry structured data (e.g. { attemptsLeft } / { count }).
export type ErrorDetails = ErrorDetail[] | Record<string, unknown>;

/**
 * Application error carrying an HTTP status, a stable code and optional field
 * details. Services and middleware throw these; the central error handler turns
 * them into the one JSON error shape.
 */
export class AppError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: ErrorDetails;
  // Marks errors that are safe to describe to the client. Everything else is
  // reported as a generic 500.
  readonly expose = true;

  constructor(statusCode: number, code: ErrorCode, message: string, details?: ErrorDetails) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, AppError);
  }

  static badRequest(code: ErrorCode, message: string, details?: ErrorDetails) {
    return new AppError(400, code, message, details);
  }

  static validation(message: string, details?: ErrorDetail[]) {
    return new AppError(400, 'VALIDATION_ERROR', message, details);
  }

  static invalidAssignee(message = 'The assignee must be an agent or admin') {
    return new AppError(400, 'INVALID_ASSIGNEE', message);
  }

  static unauthorized(message = 'Authentication required') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }

  static forbidden(message = 'You do not have access to this resource') {
    return new AppError(403, 'FORBIDDEN', message);
  }

  static forbiddenOrigin(message = 'Request origin is not allowed') {
    return new AppError(403, 'FORBIDDEN_ORIGIN', message);
  }

  static notFound(message = 'Resource not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  static emailTaken(message = 'An account with this email already exists') {
    return new AppError(409, 'EMAIL_TAKEN', message);
  }

  static categoryNameTaken(message = 'A category with this name already exists') {
    return new AppError(409, 'CATEGORY_NAME_TAKEN', message);
  }

  static idempotencyKeyReused(message = 'This Idempotency-Key was already used with a different request body') {
    return new AppError(409, 'IDEMPOTENCY_KEY_REUSED', message);
  }

  static emailNotVerified(message = 'Verify your email to continue') {
    return new AppError(403, 'EMAIL_NOT_VERIFIED', message);
  }

  static invalidCode(attemptsLeft: number, message = "That code isn't right") {
    return new AppError(400, 'INVALID_CODE', message, { attemptsLeft });
  }

  static codeExpired(message = 'This code has expired') {
    return new AppError(400, 'CODE_EXPIRED', message);
  }

  static resetTokenInvalid(message = 'That reset link has expired') {
    return new AppError(400, 'RESET_TOKEN_INVALID', message);
  }

  static invalidCurrentPassword(message = 'Your current password is incorrect') {
    return new AppError(400, 'INVALID_CURRENT_PASSWORD', message);
  }

  static hasActiveRequests(count: number, message = 'You have open requests') {
    return new AppError(409, 'HAS_ACTIVE_REQUESTS', message, { count });
  }

  static tooManyAttempts(message = 'Too many attempts. Request a new code') {
    return new AppError(429, 'TOO_MANY_ATTEMPTS', message);
  }

  static invalidTransition(message = 'That status change is not allowed') {
    return new AppError(409, 'INVALID_STATUS_TRANSITION', message);
  }

  static versionConflict(
    message = 'This request was changed by someone else. Reload to see the latest.'
  ) {
    return new AppError(409, 'VERSION_CONFLICT', message);
  }

  static requestFinalized(message = 'This request is closed or cancelled') {
    return new AppError(409, 'REQUEST_FINALIZED', message);
  }

  static rateLimited(message = 'Too many requests, please try again later') {
    return new AppError(429, 'RATE_LIMITED', message);
  }

  static serviceUnavailable(message = 'Service temporarily unavailable') {
    return new AppError(503, 'SERVICE_UNAVAILABLE', message);
  }

  static httpsRequired() {
    return new AppError(426, 'HTTPS_REQUIRED', 'Use HTTPS to access this service');
  }
}
