import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Popover from "@radix-ui/react-popover";
import { notificationsApi } from "../api/endpoints/notifications";
import { queryKeys } from "../api/queryKeys";
import type { AppNotification } from "../api/types";
import { formatRelative } from "../lib/format";
import { cn } from "../lib/cn";
import { Icon, Spinner } from "./Icon";

// Poll the unread count on a modest interval; the list itself loads on open.
const POLL_MS = 30_000;

export function NotificationBell({ onDark }: { onDark?: boolean }) {
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();

  const unread = useQuery({
    queryKey: queryKeys.notificationsUnread,
    queryFn: notificationsApi.unreadCount,
    refetchInterval: POLL_MS,
  });
  const count = unread.data?.count ?? 0;

  const list = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: () => notificationsApi.list({ pageSize: 10 }),
    enabled: open,
  });

  const markRead = useMutation({
    mutationFn: notificationsApi.markRead,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.notifications });
      void qc.invalidateQueries({ queryKey: queryKeys.notificationsUnread });
    },
  });

  function openItem(n: AppNotification) {
    if (!n.read) markRead.mutate({ ids: [n.id] });
    setOpen(false);
    if (n.requestId) navigate(`/requests/${n.requestId}`);
  }

  const items = list.data?.data ?? [];

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          aria-label={count > 0 ? `Notifications, ${count} unread` : "Notifications"}
          className={cn(
            "relative rounded-md p-2 outline-none",
            onDark ? "text-rail-text hover:text-white" : "text-ink hover:bg-paper",
          )}
        >
          <Icon name="bell" size={18} />
          {count > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-[17px] items-center justify-center rounded-full bg-urgent px-1 text-[10.5px] font-semibold leading-[17px] text-white">
              {count > 9 ? "9+" : count}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          className="z-50 w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-[11px] border border-line bg-surface shadow-[0_14px_32px_rgba(21,48,42,0.16)]"
        >
          <header className="flex items-center justify-between border-b border-line-2 px-3.5 py-2.5">
            <span className="text-[13.5px] font-semibold text-ink">Notifications</span>
            {count > 0 && (
              <button
                onClick={() => markRead.mutate({ all: true })}
                disabled={markRead.isPending}
                className="flex items-center gap-1 text-[12.5px] text-ink-2 hover:text-ink disabled:opacity-50"
              >
                <Icon name="check-check" size={14} /> Mark all read
              </button>
            )}
          </header>

          <div className="max-h-[22rem] overflow-y-auto">
            {list.isLoading ? (
              <div className="flex items-center justify-center gap-2 px-3.5 py-8 text-[13px] text-ink-2">
                <Spinner size={15} /> Loading…
              </div>
            ) : items.length === 0 ? (
              <div className="px-3.5 py-10 text-center text-[13px] text-ink-2">You're all caught up.</div>
            ) : (
              <ul className="divide-y divide-line-2">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => openItem(n)}
                      className={cn(
                        "flex w-full items-start gap-2.5 px-3.5 py-3 text-left outline-none hover:bg-paper",
                        !n.read && "bg-paper/60",
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                          n.read ? "bg-transparent" : "bg-urgent",
                        )}
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-[13px] leading-snug", n.read ? "text-ink-2" : "text-ink")}>
                          {n.message}
                        </span>
                        <span className="mt-0.5 block text-[11.5px] text-ink-3">{formatRelative(n.createdAt)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <footer className="border-t border-line-2 px-3.5 py-2">
            <button
              onClick={() => {
                setOpen(false);
                navigate("/notifications");
              }}
              className="w-full rounded-md py-1.5 text-center text-[12.5px] font-medium text-ink-2 hover:bg-paper hover:text-ink"
            >
              View all notifications
            </button>
          </footer>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
