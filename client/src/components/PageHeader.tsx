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
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-surface px-5 md:px-7">
      <div className="min-w-0">
        {back && (
          <Link to={back.to} className="mb-0.5 inline-flex items-center gap-1.5 text-[13px] text-ink-2 hover:text-ink">
            <Icon name="arrow-left" size={16} /> {back.label}
          </Link>
        )}
        {title && <h1 className="truncate text-[20px] font-semibold tracking-[-0.01em] text-ink">{title}</h1>}
      </div>
      {right && <div className="flex items-center gap-3">{right}</div>}
    </header>
  );
}

export function PageBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`px-5 py-6 md:px-7 ${className}`}>{children}</div>;
}
