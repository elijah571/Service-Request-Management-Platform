import { cn } from "../lib/cn";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]![0] : "";
  return (first + last).toUpperCase();
}

export function Avatar({
  name,
  size = "md",
  onRail = false,
}: {
  name: string;
  size?: "md" | "sm";
  onRail?: boolean;
}) {
  const dim = size === "sm" ? "h-6 w-6 text-[10px]" : "h-8 w-8 text-[12px]";
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        dim,
        onRail ? "bg-rail-avatar text-white" : "bg-[#DDE7E3] text-ink",
      )}
    >
      {initials(name)}
    </span>
  );
}
