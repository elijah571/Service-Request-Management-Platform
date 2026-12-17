import type { RequestEvent } from "../api/types";
import { StatusPill } from "./StatusPill";
import { Icon } from "./Icon";
import { format } from "date-fns";

function statusIcon(e: RequestEvent): string {
  if (e.type === "CREATED") return "plus";
  if (e.type === "ASSIGNMENT_CHANGED") return "user-check";
  if (e.toStatus === "ON_HOLD") return "pause";
  if (e.toStatus === "IN_PROGRESS") return "play";
  if (e.toStatus === "RESOLVED") return "circle-check";
  return "refresh-cw";
}

function Line({ e }: { e: RequestEvent }) {
  const actor = <span className="font-semibold text-ink">{e.actor.name}</span>;
  if (e.type === "CREATED") return <p className="text-[13.5px] text-ink-2">{actor} submitted this request</p>;
  if (e.type === "ASSIGNMENT_CHANGED") {
    if (e.toAssignee)
      return <p className="text-[13.5px] text-ink-2">{actor} assigned it to <span className="font-semibold text-ink">{e.toAssignee.name}</span></p>;
    return <p className="text-[13.5px] text-ink-2">{actor} removed <span className="font-semibold text-ink">{e.fromAssignee?.name}</span></p>;
  }
  return (
    <div className="text-[13.5px] text-ink-2">
      <span>{actor} changed the status</span>
      <span className="mt-1.5 flex items-center gap-1.5">
        {e.fromStatus && <StatusPill status={e.fromStatus} />}
        <Icon name="chevron-down" size={14} className="-rotate-90 text-ink-3" />
        {e.toStatus && <StatusPill status={e.toStatus} />}
      </span>
    </div>
  );
}

export function ActivityFeed({ events }: { events: RequestEvent[] }) {
  const ordered = [...events].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return (
    <ol className="relative">
      <span className="absolute left-[71px] top-2 bottom-2 w-0.5 bg-line-2" aria-hidden />
      {ordered.map((e) => {
        const d = new Date(e.createdAt);
        return (
          <li key={e.id} className="relative flex gap-3 pb-5 last:pb-0">
            <div className="w-[106px] shrink-0 pt-0.5 text-right text-[12px] text-ink-2">
              <div>{format(d, "EEE d MMM")}</div>
              <div>{format(d, "HH:mm")}</div>
            </div>
            <div className="relative z-10 mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 border-line bg-surface text-ink-2">
              <Icon name={statusIcon(e)} size={12} />
            </div>
            <div className="min-w-0 flex-1">
              <Line e={e} />
              {e.note && (
                <div className="mt-1.5 rounded-md bg-paper px-[11px] py-2 text-[13px] text-ink">{e.note}</div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
