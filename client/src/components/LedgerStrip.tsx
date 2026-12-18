import { Link } from "react-router-dom";

export interface LedgerColumn {
  value: number;
  label: string;
  definition?: string;
  action?: { label: string; to: string };
}

export function LedgerStrip({ columns }: { columns: LedgerColumn[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
      {columns.map((c) => (
        <div key={c.label} className="min-w-0 rounded-[10px] border border-line bg-surface px-4 py-4 sm:px-5">
          <div className="text-[26px] font-semibold leading-none tabular-nums text-ink sm:text-[30px]">{c.value}</div>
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
