import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icon } from "./Icon";

type Tone = "warning" | "info" | "error" | "success";

const TONES: Record<Tone, { cls: string; icon: string; iconColor?: string }> = {
  warning: { cls: "bg-[#FCF1DE] border-[#F0D19D] text-[#6E4300]", icon: "triangle-alert" },
  info: { cls: "bg-[#EEF2F1] border-line text-ink", icon: "circle-help" },
  error: { cls: "bg-[#FBE9EE] border-[#F0C2CF] text-[#7F1934]", icon: "triangle-alert" },
  success: { cls: "bg-[#F2FAF5] border-[#BFE0CB] text-ink", icon: "circle-check", iconColor: "var(--color-resolved)" },
};

export function Banner({
  tone,
  children,
  action,
  role,
}: {
  tone: Tone;
  children: ReactNode;
  action?: ReactNode;
  role?: "alert" | "status";
}) {
  const t = TONES[tone];
  return (
    <div
      role={role}
      className={cn("flex items-start gap-2.5 rounded-lg border px-3.5 py-[11px] text-[13.5px]", t.cls)}
    >
      <span className="mt-0.5 shrink-0" style={t.iconColor ? { color: t.iconColor } : undefined}>
        <Icon name={t.icon} size={16} />
      </span>
      <div className="flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
