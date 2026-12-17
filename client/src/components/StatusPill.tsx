import type { RequestStatus } from "../api/types";
import { STATUS_META, statusColors } from "../lib/status";

export function StatusPill({ status }: { status: RequestStatus }) {
  const c = statusColors(status);
  return (
    <span
      className="inline-flex h-[22px] items-center gap-[7px] rounded-full pl-2 pr-[9px] text-[12px] font-medium"
      style={{ background: c.bg, color: c.text }}
    >
      <span className="h-[7px] w-[7px] rounded-full" style={{ background: c.dot }} />
      {STATUS_META[status].label}
    </span>
  );
}
