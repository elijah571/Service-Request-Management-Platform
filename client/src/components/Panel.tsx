import type { ReactNode } from "react";
import { cn } from "../lib/cn";

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[10px] border border-line bg-surface", className)}>
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  right,
}: {
  title: ReactNode;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-line-2 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-[18px]">
      <h2 className="min-w-0 text-[15px] font-semibold text-ink">{title}</h2>
      {right}
    </div>
  );
}

export function PanelBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("px-[18px] py-4", className)}>{children}</div>;
}
