import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { RequestStatus, Priority } from "../api/types";

export function Button({
  children,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger";
}) {
  const styles = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700",
    secondary: "bg-slate-100 text-slate-800 hover:bg-slate-200",
    danger: "bg-rose-600 text-white hover:bg-rose-700",
  }[variant];
  return (
    <button
      {...props}
      className={`rounded-md px-3 py-2 text-sm font-medium disabled:opacity-50 ${styles} ${props.className ?? ""}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      {children}
    </div>
  );
}

const STATUS_COLORS: Record<RequestStatus, string> = {
  OPEN: "bg-sky-100 text-sky-800",
  IN_PROGRESS: "bg-amber-100 text-amber-800",
  ON_HOLD: "bg-slate-200 text-slate-700",
  RESOLVED: "bg-emerald-100 text-emerald-800",
  CLOSED: "bg-slate-100 text-slate-500",
  CANCELLED: "bg-rose-100 text-rose-700",
};

export function StatusBadge({ status }: { status: RequestStatus }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_COLORS[status]}`}>
      {status.replace("_", " ")}
    </span>
  );
}

const PRIORITY_COLORS: Record<Priority, string> = {
  LOW: "text-slate-500",
  MEDIUM: "text-sky-600",
  HIGH: "text-amber-600",
  URGENT: "text-rose-600",
};

export function PriorityTag({ priority }: { priority: Priority }) {
  return <span className={`text-xs font-semibold ${PRIORITY_COLORS[priority]}`}>{priority}</span>;
}

export function ErrorText({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-rose-600">{message}</p>;
}

export function Spinner() {
  return <div className="p-8 text-center text-slate-400">Loading…</div>;
}
