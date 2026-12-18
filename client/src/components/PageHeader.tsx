import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";

export function PageHeader({
  title,
  back,
  right,
}: {
  title?: ReactNode;
  back?: { to: string; label: string };
  right?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line bg-surface px-5 py-2 md:px-7">
      <div className="min-w-0 flex-1">
        {back && (
          <Link to={back.to} className="mb-0.5 inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
            <Icon name="arrow-left" size={16} /> {back.label}
          </Link>
        )}
        {title && <h1 className="truncate text-[20px] font-semibold tracking-[-0.01em] text-ink">{title}</h1>}
      </div>
      {right && <div className="ml-auto flex w-full max-w-full items-center justify-end gap-3 sm:w-auto">{right}</div>}
    </header>
  );
}

export function PageBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px-5 py-6 md:px-7 ${className}`}>{children}</div>;
}
