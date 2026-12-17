import { api, apiList, type PageMeta } from "./client";
import type {
  User,
  ServiceRequest,
  RequestDetail,
  DashboardSummary,
  Role,
  RequestStatus,
  Priority,
  Category,
} from "./types";

// --- Auth ---
export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    api<User>("/v1/auth/register", { method: "POST", body }),
  login: (body: { email: string; password: string }) =>
    api<User>("/v1/auth/login", { method: "POST", body }),
  logout: () => api<{ success: boolean }>("/v1/auth/logout", { method: "POST" }),
  me: () => api<User>("/v1/auth/me"),
};

// --- Users (admin) ---
export const usersApi = {
  listStaff: (role?: "AGENT" | "ADMIN") =>
    api<User[]>(`/v1/users${role ? `?role=${role}` : ""}`),
  createAgent: (body: { name: string; email: string; password: string }) =>
    api<User>("/v1/users", { method: "POST", body }),
};

// --- Requests ---
export interface RequestFilters {
  q?: string;
  status?: RequestStatus[];
  priority?: Priority;
  category?: Category;
  assigneeId?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "createdAt" | "updatedAt" | "priority";
  sortOrder?: "asc" | "desc";
}

function toQuery(filters: RequestFilters): string {
  const p = new URLSearchParams();
  if (filters.q) p.set("q", filters.q);
  if (filters.status?.length) p.set("status", filters.status.join(","));
  if (filters.priority) p.set("priority", filters.priority);
  if (filters.category) p.set("category", filters.category);
  if (filters.assigneeId) p.set("assigneeId", filters.assigneeId);
  if (filters.page) p.set("page", String(filters.page));
  if (filters.pageSize) p.set("pageSize", String(filters.pageSize));
  if (filters.sortBy) p.set("sortBy", filters.sortBy);
  if (filters.sortOrder) p.set("sortOrder", filters.sortOrder);
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const requestsApi = {
  list: (filters: RequestFilters = {}) =>
    apiList<ServiceRequest[]>(`/v1/requests${toQuery(filters)}`),
  get: (id: string) => api<RequestDetail>(`/v1/requests/${id}`),
  create: (
    body: {
      title: string;
      description: string;
      category: Category;
      priority?: Priority;
    },
    idempotencyKey: string,
  ) =>
    api<ServiceRequest>("/v1/requests", {
      method: "POST",
      body,
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  changeStatus: (
    id: string,
    body: { status: RequestStatus; version: number; note?: string },
  ) => api<ServiceRequest>(`/v1/requests/${id}/status`, { method: "PATCH", body }),
  changeAssignee: (
    id: string,
    body: { assigneeId: string | null; version: number },
  ) =>
    api<ServiceRequest>(`/v1/requests/${id}/assignee`, { method: "PATCH", body }),
};

// --- Dashboard ---
export const dashboardApi = {
  summary: () => api<DashboardSummary>("/v1/dashboard/summary"),
};

export type { PageMeta, Role };
