import type { ReactNode } from "react";
import { Icon } from "./Icon";

// Success "confirm fix" callout (prompt §6).
export function Callout({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="rounded-[10px] border border-[#BFE0CB] bg-[#F2FAF5] px-[18px] py-4">
      <div className="flex gap-3">
        <span className="mt-0.5 shrink-0" style={{ color: "var(--color-resolved)" }}>
          <Icon name="circle-check" size={22} />
        </span>
        <div>
          <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
          <p className="mt-1 text-[13.5px] text-ink-2">{children}</p>
        </div>
      </div>
      {actions && <div className="mt-3 flex gap-3 pl-[34px]">{actions}</div>}
    </div>
  );
}
