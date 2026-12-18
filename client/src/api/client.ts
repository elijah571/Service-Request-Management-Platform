import { refreshSession } from "./refresh";
import { notifySessionExpired } from "./sessionExpiry";

const BASE = "/api/v1";

export interface FieldError {
  path?: string;
  field?: string;
  message: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: FieldError[] & Record<string, unknown>;
  raw?: unknown;

  constructor(status: number, code: string, message: string, raw?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.raw = raw;
    const details = (raw as { error?: { details?: FieldError[] } })?.error
      ?.details;
    if (details) this.details = details as ApiError["details"];
  }
}

export interface ApiErrorPayload {
  name: "ApiError";
  status: number;
  code: string;
  message: string;
  details?: ApiError["details"];
}

export function isApiError(error: unknown): error is ApiError | ApiErrorPayload {
  if (error instanceof ApiError) return true;
  if (!error || typeof error !== "object") return false;
  const candidate = error as Partial<ApiErrorPayload>;
  return (
    candidate.name === "ApiError" &&
    typeof candidate.status === "number" &&
    typeof candidate.code === "string" &&
    typeof candidate.message === "string"
  );
}

export function serializeApiError(error: ApiError): ApiErrorPayload {
  return {
    name: "ApiError",
    status: error.status,
    code: error.code,
    message: error.message,
    ...(error.details ? { details: error.details } : {}),
  };
}

interface RequestInit_ {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  _retry?: boolean;
}

async function raw(path: string, init: RequestInit_): Promise<Response> {
  const { method = "GET", body, headers = {} } = init;
  return fetch(`${BASE}${path}`, {
    method,
    credentials: "same-origin",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function parse(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Core request. On a 401 from any non-auth call, refresh once (single-flight)
 * and retry once. If the refresh fails, the session is over: signal the app to
 * clear the cache and go to /login.
 */
export async function request<T>(path: string, init: RequestInit_ = {}): Promise<T> {
  const res = await raw(path, init);

  const isAuthPath = path.startsWith("/auth/");
  if (res.status === 401 && !init._retry && !isAuthPath) {
    const ok = await refreshSession();
    if (ok) return request<T>(path, { ...init, _retry: true });
    notifySessionExpired();
  }

  const json = await parse(res);
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string } })?.error;
    throw new ApiError(
      res.status,
      err?.code ?? "UNKNOWN",
      err?.message ?? "Something went wrong",
      json,
    );
  }
  return (json as { data: T })?.data as T;
}

// Variant that returns the whole envelope (used for paginated lists needing meta).
export async function requestEnvelope<T>(
  path: string,
  init: RequestInit_ = {},
): Promise<T> {
  const res = await raw(path, init);
  if (res.status === 401 && !init._retry && !path.startsWith("/auth/")) {
    const ok = await refreshSession();
    if (ok) return requestEnvelope<T>(path, { ...init, _retry: true });
    notifySessionExpired();
  }
  const json = await parse(res);
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string } })?.error;
    throw new ApiError(
      res.status,
      err?.code ?? "UNKNOWN",
      err?.message ?? "Something went wrong",
      json,
    );
  }
  return json as T;
}
