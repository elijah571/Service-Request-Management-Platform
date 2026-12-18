import { Link } from "react-router-dom";
import type { ServiceRequest } from "../api/types";
import { StatusPill } from "./StatusPill";
import { PrioritySignal } from "./PrioritySignal";
import { whatHappensNext } from "../lib/nextStep";

// Mobile card (below 640px) for list rows.
export function RequestCard({ request }: { request: ServiceRequest }) {
  const next = whatHappensNext(request);
  return (
    <Link
      to={`/requests/${request.id}`}
      className="block rounded-[12px] border border-line bg-surface px-3.5 py-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[12px] text-ink-2">{request.reference}</span>
        <StatusPill status={request.status} />
      </div>
      <div className="mt-1 break-words text-[15px] font-semibold text-ink">{request.title}</div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <PrioritySignal priority={request.priority} />
        <span className={next.emphasize ? "text-[13px] font-semibold text-ink" : "text-[13px] text-ink-2"}>{next.text}</span>
      </div>
    </Link>
  );
}
