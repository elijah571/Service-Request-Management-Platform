import type { ReactNode } from "react";
import { Icon } from "./Icon";

export function EmptyState({
  title,
  description,
  action,
  icon = "inbox",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <Icon name={icon} size={34} strokeWidth={1.5} className="text-ink-3" />
      <h3 className="mt-3 text-[17px] font-semibold text-ink">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[14px] text-ink-2">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
