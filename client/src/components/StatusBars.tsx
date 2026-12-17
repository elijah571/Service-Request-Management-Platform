import type { RequestStatus } from "../api/types";
import { STATUS_META, STATUS_ORDER, statusColors } from "../lib/status";

// Horizontal bars in workflow order (never sorted by size).
export function StatusBars({ byStatus }: { byStatus: Record<RequestStatus, number> }) {
  const max = Math.max(1, ...STATUS_ORDER.map((s) => byStatus[s] ?? 0));
  return (
    <div className="space-y-2.5">
      {STATUS_ORDER.map((status) => {
        const value = byStatus[status] ?? 0;
        const c = statusColors(status);
        return (
          <div key={status} className="flex items-center gap-3" title={`${STATUS_META[status].label}: ${value} requests`}>
            <div className="flex w-28 shrink-0 items-center gap-2 text-[13px] text-ink-2">
              <span className="h-2 w-2 rounded-full" style={{ background: c.dot }} />
              {STATUS_META[status].label}
            </div>
            <div className="flex-1 border-l border-ink-3 pl-0">
              <div
                className="h-3.5 rounded-r-[4px]"
                style={{ width: `${(value / max) * 100}%`, minWidth: value > 0 ? 3 : 0, background: "var(--color-chart)" }}
              />
            </div>
            <div className="w-9 shrink-0 text-right text-[13px] font-medium tabular-nums text-ink">{value}</div>
          </div>
        );
      })}
    </div>
  );
}
