import { useEffect, useState } from "react";
import type { Role, ServiceRequestDetail } from "../api/types";
import { buildStays, journeyView, stayDurationLabel, journeyA11yText } from "../lib/journey";
import { nextStepLine } from "../lib/nextStep";
import { STATUS_META, statusColors } from "../lib/status";

const FUTURE_WHEN_OPEN = ["In progress", "Resolved", "Closed"];

export function JourneyRail({ request, role }: { request: ServiceRequestDetail; role: Role }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const allStays = buildStays(request.events, request.status, now);
  const { collapsed, stays, longestIndex } = journeyView(allStays);
  const next = nextStepLine(request, role);
  const showFuture = request.status === "OPEN";

  return (
    <div>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-[15px] font-semibold text-ink">Where this request is</h2>
        <p className="text-[12.5px] leading-snug text-ink-2 sm:text-right sm:text-[13px]">
          {next.lead}{" "}
          {next.bold && <span className="font-medium text-ink">{next.bold}</span>}
          {next.bold && next.tail ? " " : ""}
          {next.tail}
        </p>
      </div>

      <p className="sr-only">{journeyA11yText(allStays)}</p>

      {/* Horizontal (>= 640px) */}
      <div className="mt-4 hidden items-start gap-[3px] sm:flex">
        {collapsed > 0 && (
          <div className="shrink-0 self-stretch pr-2 text-[12px] text-ink-3">+{collapsed} earlier</div>
        )}
        {stays.map((stay, i) => {
          const c = statusColors(stay.status);
          return (
            <div key={i} className="min-w-0 flex-1">
              <div className="relative">
                <div className="h-2 rounded-[2px]" style={{ background: c.dot }} />
                {stay.isCurrent && (
                  <span
                    className="absolute -top-1 right-0 h-4 w-4 rounded-full ring-[3px] ring-white"
                    style={{ background: c.dot }}
                  />
                )}
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="h-[7px] w-[7px] rounded-full" style={{ background: c.dot }} />
                <span className="text-[12.5px] font-semibold text-ink">{STATUS_META[stay.status].label}</span>
              </div>
              <div className={i === longestIndex ? "text-[12px] font-medium text-ink" : "text-[12px] text-ink-2"}>
                {stayDurationLabel(stay)}
              </div>
            </div>
          );
        })}
        {showFuture &&
          FUTURE_WHEN_OPEN.map((label) => (
            <div key={label} className="min-w-0 flex-1">
              <div className="h-2 rounded-[2px] border-2 border-dashed border-ink-3 bg-transparent" />
              <div className="mt-2 text-[12.5px] font-semibold text-ink-3">{label}</div>
            </div>
          ))}
      </div>

      {/* Vertical (< 640px) */}
      <ul className="mt-4 space-y-2.5 sm:hidden">
        {stays.map((stay, i) => {
          const c = statusColors(stay.status);
          return (
            <li key={i} className="flex items-center gap-3">
              <span className="h-6 w-1.5 rounded-sm" style={{ background: c.dot }} />
              <span className="flex-1 text-[14px] font-semibold text-ink">{STATUS_META[stay.status].label}</span>
              <span className="text-[12px] text-ink-2">{stayDurationLabel(stay)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
