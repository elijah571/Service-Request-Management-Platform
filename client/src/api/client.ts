// Typed fetch wrapper. Calls /api on the same origin, so cookies travel
// automatically and no code ever touches a token. On 401 it refreshes once
// (one refresh at a time across tabs via the Web Locks API) and retries.

export class ApiError extends Error {
  status: number;
  code: string;
  details?: { field?: string; message: string }[];

  constructor(
    status: number,
    code: string,
    message: string,
    details?: { field?: string; message: string }[],
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  _retry?: boolean;
}

let refreshing: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const res = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "include",
  });
  return res.ok;
}

// Single refresh at a time within the tab (module promise) and across tabs
// (Web Locks). Other callers await the same rotation instead of racing it.
function refreshOnce(): Promise<boolean> {
  if (!refreshing) {
    const run = () =>
      "locks" in navigator
        ? navigator.locks.request("srm-refresh", doRefresh)
        : doRefresh();
    refreshing = Promise.resolve(run()).finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, headers = {}, _retry = false } = options;

  const res = await fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Refresh-and-retry once, except on the auth endpoints themselves (but /me
  // should refresh so an expired access token is transparently renewed).
  const isAuthEndpoint =
    path.startsWith("/v1/auth/") && !path.startsWith("/v1/auth/me");
  if (res.status === 401 && !_retry && !isAuthEndpoint) {
    const ok = await refreshOnce();
    if (ok) return api<T>(path, { ...options, _retry: true });
  }

  const text = await res.text();
  const json = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const err = json?.error ?? {};
    throw new ApiError(
      res.status,
      err.code ?? "UNKNOWN",
      err.message ?? "Request failed",
      err.details,
    );
  }

  return json?.data as T;
}

// For list endpoints that also return `meta`.
export async function apiList<T>(
  path: string,
  options: RequestOptions = {},
): Promise<{ data: T; meta: PageMeta }> {
  const { method = "GET", body, headers = {}, _retry = false } = options;
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && !_retry) {
    const ok = await refreshOnce();
    if (ok) return apiList<T>(path, { ...options, _retry: true });
  }
  const text = await res.text();
  const json = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const err = json?.error ?? {};
    throw new ApiError(res.status, err.code ?? "UNKNOWN", err.message ?? "Request failed", err.details);
  }
  return { data: json.data as T, meta: json.meta as PageMeta };
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
