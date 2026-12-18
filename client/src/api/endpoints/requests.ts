import { request, requestEnvelope } from "../client";
import type {
  Paginated,
  ServiceRequest,
  ServiceRequestDetail,
  RequestStatus,
  Priority,
} from "../types";

export interface RequestFilters {
  q?: string;
  status?: RequestStatus[];
  priority?: Priority;
  categoryId?: string;
  assigneeId?: string; // id or "unassigned"
  sortBy?: "createdAt" | "updatedAt" | "priority";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function filtersToQuery(f: RequestFilters): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.status?.length) p.set("status", f.status.join(","));
  if (f.priority) p.set("priority", f.priority);
  if (f.categoryId) p.set("categoryId", f.categoryId);
  if (f.assigneeId) p.set("assigneeId", f.assigneeId);
  if (f.sortBy) p.set("sortBy", f.sortBy);
  if (f.sortOrder) p.set("sortOrder", f.sortOrder);
  if (f.page) p.set("page", String(f.page));
  if (f.pageSize) p.set("pageSize", String(f.pageSize));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const requestsApi = {
  list: (filters: RequestFilters = {}) =>
    requestEnvelope<Paginated<ServiceRequest>>(
      `/requests${filtersToQuery(filters)}`,
    ),
  get: (id: string) => request<ServiceRequestDetail>(`/requests/${id}`),
  create: (
    body: {
      title: string;
      description: string;
      categoryId: string;
      priority: Priority;
    },
    idempotencyKey: string,
  ) =>
    request<ServiceRequest>("/requests", {
      method: "POST",
      body,
      headers: { "Idempotency-Key": idempotencyKey },
    }),
  changeStatus: (
    id: string,
    body: { status: RequestStatus; note?: string; version: number },
  ) =>
    request<ServiceRequest>(`/requests/${id}/status`, { method: "PATCH", body }),
  changeAssignee: (
    id: string,
    body: { assigneeId: string | null; version: number },
  ) =>
    request<ServiceRequest>(`/requests/${id}/assignee`, {
      method: "PATCH",
      body,
    }),
};
