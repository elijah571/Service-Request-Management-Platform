import { request } from "../client";
import type { RequestCategory } from "../types";

export const categoriesApi = {
  list: () => request<RequestCategory[]>("/categories"),
  listAll: () => request<RequestCategory[]>("/categories?includeInactive=true"),
  create: (body: { name: string; description?: string }) =>
    request<RequestCategory>("/categories", { method: "POST", body }),
  update: (id: string, body: { name?: string; description?: string | null; isActive?: boolean }) =>
    request<RequestCategory>(`/categories/${id}`, { method: "PATCH", body }),
};
