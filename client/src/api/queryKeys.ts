import type { RequestFilters } from "./endpoints/requests";

export const queryKeys = {
  me: ["me"] as const,
  requests: (filters: RequestFilters) => ["requests", filters] as const,
  request: (id: string) => ["request", id] as const,
  summary: ["summary"] as const,
  staff: ["staff"] as const,
  categories: ["categories"] as const,
  notifications: ["notifications"] as const,
  notificationsUnread: ["notifications", "unread-count"] as const,
};
