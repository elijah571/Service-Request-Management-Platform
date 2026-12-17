import { cn } from "../lib/cn";
import { Icon } from "./Icon";

function pageList(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) out.push("…");
  for (let p = start; p <= end; p++) out.push(p);
  if (end < total - 1) out.push("…");
  out.push(total);
  return out;
}

export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPage: (p: number) => void;
}) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = "flex h-[30px] min-w-[30px] items-center justify-center rounded-[6px] border border-line px-2 text-[13px] disabled:opacity-40";
  return (
    <nav aria-label="Request pages" className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-[13px] text-ink-2">Showing {from}–{to} of {total}</p>
      <div className="flex max-w-full flex-wrap items-center gap-1">
        <button className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <Icon name="chevron-down" size={14} className="rotate-90" />
        </button>
        {pageList(page, totalPages).map((p, i) =>
          p === "…" ? (
            <span key={`e${i}`} className="px-1 text-ink-3">…</span>
          ) : (
            <button key={p} aria-current={p === page ? "page" : undefined} aria-label={`Page ${p}`} onClick={() => onPage(p)} className={cn(btn, p === page && "border-ink bg-ink text-white")}>
              {p}
            </button>
          ),
        )}
        <button className={btn} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <Icon name="chevron-down" size={14} className="-rotate-90" />
        </button>
      </div>
    </nav>
  );
}
