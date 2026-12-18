import { useSearchParams, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notificationsApi } from "../../api/endpoints/notifications";
import { queryKeys } from "../../api/queryKeys";
import type { AppNotification } from "../../api/types";
import { PageHeader, PageBody } from "../../components/PageHeader";
import { Pagination } from "../../components/Pagination";
import { EmptyState } from "../../components/EmptyState";
import { Icon, Spinner } from "../../components/Icon";
import { formatRelative } from "../../lib/format";
import { cn } from "../../lib/cn";

const PAGE_SIZE = 20;

export function NotificationsPage() {
  const [params, setParams] = useSearchParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const page = Math.max(1, Number(params.get("page")) || 1);

  const query = useQuery({
    queryKey: [...queryKeys.notifications, page],
    queryFn: () => notificationsApi.list({ page, pageSize: PAGE_SIZE }),
  });

  const markRead = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.notifications });
      void qc.invalidateQueries({ queryKey: queryKeys.notificationsUnread });
    },
  });

  const items = query.data?.data ?? [];
  const meta = query.data?.meta;
  const unread = meta?.unreadCount ?? 0;

  function open(n: AppNotification) {
    if (!n.read) markRead.mutate({ ids: [n.id] });
    if (n.requestId) navigate(`/requests/${n.requestId}`);
  }

  function goToPage(p: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(p));
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        right={
          unread > 0 ? (
            <button
              onClick={() => markRead.mutate({ all: true })}
              disabled={markRead.isPending}
              className="flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1.5 text-[13px] text-ink-2 hover:bg-paper hover:text-ink disabled:opacity-50"
            >
              <Icon name="check-check" size={15} /> Mark all read
            </button>
          ) : undefined
        }
      />
      <PageBody>
        {query.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-[14px] text-ink-2">
            <Spinner size={16} /> Loading…
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon="bell"
            title="No notifications yet"
            description="Updates about your requests — assignments, status changes and notes — will show up here."
          />
        ) : (
          <div className="max-w-[760px]">
            <ul className="divide-y divide-line-2 overflow-hidden rounded-xl border border-line bg-surface">
              {items.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => open(n)}
                    className={cn(
                      "flex w-full items-start gap-3 px-4 py-3.5 text-left outline-none hover:bg-paper",
                      !n.read && "bg-paper/60",
                    )}
                  >
                    <span
                      className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read ? "bg-transparent" : "bg-urgent")}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className={cn("block text-[14px] leading-snug", n.read ? "text-ink-2" : "text-ink")}>
                        {n.message}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-ink-3">{formatRelative(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {meta && meta.totalPages > 1 && (
              <div className="mt-4">
                <Pagination
                  page={meta.page}
                  pageSize={meta.pageSize}
                  total={meta.total}
                  totalPages={meta.totalPages}
                  onPage={goToPage}
                />
              </div>
            )}
          </div>
        )}
      </PageBody>
    </>
  );
}
