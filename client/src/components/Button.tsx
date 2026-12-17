import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../lib/cn";
import { Icon, Spinner } from "./Icon";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "danger-solid";
type Size = "default" | "sm" | "block";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: string;
}

const VARIANTS: Record<Variant, string> = {
  primary: "bg-ink text-white hover:bg-[#1c3e36]",
  secondary: "bg-surface text-ink border border-line hover:bg-paper",
  ghost: "bg-transparent text-ink-2 hover:bg-paper",
  danger: "bg-surface text-[var(--color-cancelled-text)] border border-[#EBC3CF] hover:bg-[#FCF3F6]",
  "danger-solid": "bg-[var(--color-cancelled-text)] text-white hover:bg-[#8A1C37]",
};

const SIZES: Record<Size, string> = {
  default: "h-9 px-3.5 text-sm",
  sm: "h-[30px] px-[11px] text-[13px]",
  block: "h-[42px] w-full px-3.5 text-sm",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "default", loading, icon, children, className, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-[7px] rounded-[6px] font-medium transition-colors disabled:cursor-not-allowed",
        loading && "opacity-55",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <Spinner size={size === "sm" ? 14 : 16} /> : icon ? <Icon name={icon} size={size === "sm" ? 14 : 16} /> : null}
      {children}
    </button>
  );
});
