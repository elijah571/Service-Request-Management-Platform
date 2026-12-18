import { request, requestEnvelope } from "../client";
import type { NotificationList } from "../types";

interface ListParams {
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

export const notificationsApi = {
  list: (params: ListParams = {}) => {
    const q = new URLSearchParams();
    if (params.unread) q.set("unread", "true");
    if (params.page) q.set("page", String(params.page));
    if (params.pageSize) q.set("pageSize", String(params.pageSize));
    const qs = q.toString();
    return requestEnvelope<NotificationList>(`/notifications${qs ? `?${qs}` : ""}`);
  },
  unreadCount: () => request<{ count: number }>("/notifications/unread-count"),
  markRead: (body: { all: true } | { ids: string[] }) =>
    request<{ updated: number }>("/notifications/read", { method: "PATCH", body }),
};
