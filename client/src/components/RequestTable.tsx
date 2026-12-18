import { Link } from "react-router-dom";
import type { ServiceRequest } from "../api/types";
import { StatusPill } from "./StatusPill";
import { PrioritySignal } from "./PrioritySignal";
import { CategoryLabel } from "./CategoryLabel";
import { Avatar } from "./Avatar";
import { whatHappensNext } from "../lib/nextStep";
import { formatRelative } from "../lib/format";
import { cn } from "../lib/cn";

type Variant = "customer" | "staff";

const TH = "bg-thead px-3.5 py-2.5 text-left text-[12.5px] font-medium text-ink-2 border-b border-line";
const TD = "px-3.5 py-[11px] align-middle border-b border-line-2 text-[13.5px]";

function RowLink({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <Link to={`/requests/${id}`} className="font-medium text-ink after:absolute after:inset-0 after:content-['']">
      {children}
    </Link>
  );
}

export function RequestTable({
  rows,
  variant,
  compact,
}: {
  rows: ServiceRequest[];
  variant: Variant;
  compact?: boolean;
}) {
  const staff = variant === "staff";
  return (
    <div className="w-full overflow-x-auto rounded-[10px]">
    <table className="w-full min-w-[760px] table-auto overflow-hidden rounded-[10px] border border-line bg-surface" style={{ borderCollapse: "separate", borderSpacing: 0 }}>
      <thead>
        <tr>
          <th className={cn(TH, "rounded-tl-[10px]")}>Reference</th>
          <th className={TH}>Request</th>
          {staff && <th className={TH}>Category</th>}
          <th className={TH}>Priority</th>
          <th className={TH}>Status</th>
          {staff ? <th className={TH}>Assigned to</th> : <th className={TH}>What happens next</th>}
          <th className={cn(TH, "rounded-tr-[10px] whitespace-nowrap")}>Updated</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const next = whatHappensNext(r);
          return (
            <tr key={r.id} className="relative cursor-pointer hover:bg-paper">
              <td className={cn(TD, compact && "py-2 px-3.5", "font-mono text-[12.5px] text-ink-2 whitespace-nowrap")}>
                <RowLink id={r.id}>{r.reference}</RowLink>
              </td>
              <td className={cn(TD, compact && "py-2")}>
                <div className="font-medium text-ink">{r.title}</div>
                <div className="mt-0.5 text-[12.5px] text-ink-2">
                  {staff ? r.customer.name : <CategoryLabel category={r.category} />}
                </div>
              </td>
              {staff && <td className={TD}><CategoryLabel category={r.category} /></td>}
              <td className={TD}><PrioritySignal priority={r.priority} /></td>
              <td className={TD}><StatusPill status={r.status} /></td>
              {staff ? (
                <td className={TD}>
                  {r.assignee ? (
                    <span className="inline-flex items-center gap-2"><Avatar name={r.assignee.name} size="sm" />{r.assignee.name}</span>
                  ) : (
                    <span className="italic text-ink-3">Unassigned</span>
                  )}
                </td>
              ) : (
                <td className={cn(TD, "text-ink-2")}>
                  <span className={next.emphasize ? "font-semibold text-ink underline underline-offset-2" : undefined}>{next.text}</span>
                </td>
              )}
              <td className={cn(TD, "whitespace-nowrap text-ink-2")}>{formatRelative(r.updatedAt)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}
