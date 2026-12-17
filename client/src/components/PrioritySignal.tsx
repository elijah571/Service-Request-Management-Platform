import type { Priority } from "../api/types";
import { PRIORITY_META } from "../lib/status";

const HEIGHTS = [4, 7, 10, 12];

export function PrioritySignal({
  priority,
  labelled = true,
}: {
  priority: Priority;
  labelled?: boolean;
}) {
  const { label, level } = PRIORITY_META[priority];
  const isUrgent = priority === "URGENT";
  const filled = isUrgent ? "var(--color-urgent)" : "var(--color-ink)";

  return (
    <span className="inline-flex items-center gap-2" title={label}>
      <span className="flex items-end gap-[2px]" aria-hidden>
        {HEIGHTS.map((h, i) => (
          <span
            key={i}
            className="w-[3px] rounded-[1px]"
            style={{ height: h, background: i < level ? filled : "#CCD6D2" }}
          />
        ))}
      </span>
      {labelled && (
        <span
          className="text-[13px]"
          style={{
            color: isUrgent ? "var(--color-urgent)" : "var(--color-ink-2)",
            fontWeight: isUrgent ? 600 : 400,
          }}
        >
          {label}
        </span>
      )}
    </span>
  );
}
