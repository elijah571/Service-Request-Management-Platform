import { Link } from "react-router-dom";

export interface LedgerColumn {
  value: number;
  label: string;
  definition?: string;
  action?: { label: string; to: string };
}

export function LedgerStrip({ columns }: { columns: LedgerColumn[] }) {
  return (
    <div className="grid rounded-[10px] border border-line bg-surface" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
      {columns.map((c, i) => (
        <div key={c.label} className="px-5 py-4" style={{ borderLeft: i === 0 ? undefined : "1px solid var(--color-line-2)" }}>
          <div className="text-[30px] font-semibold leading-none tabular-nums text-ink">{c.value}</div>
          <div className="mt-2 text-[13px] text-ink-2">{c.label}</div>
          {c.definition && <div className="mt-0.5 text-[11.5px] text-ink-3">{c.definition}</div>}
          {c.action && (
            <Link to={c.action.to} className="mt-1 inline-block text-[12.5px] font-medium text-ink underline underline-offset-2">
              {c.action.label}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
