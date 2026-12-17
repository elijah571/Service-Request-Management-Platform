export function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-[26px] w-[26px] items-center justify-center gap-[3px] rounded-[7px] bg-rail-avatar">
        <span className="h-1 w-1 rounded-full bg-[#8FE0B0]" />
        <span className="h-1 w-1 rounded-full bg-white" />
        <span className="h-1 w-1 rounded-full border border-white" />
      </span>
      <span className="leading-tight">
        <span className={`block text-[15.5px] font-semibold ${onDark ? "text-white" : "text-ink"}`}>SRM Platform</span>
        <span className={`block text-[11.5px] ${onDark ? "text-rail-text" : "text-ink-3"}`}>Service requests</span>
      </span>
    </div>
  );
}
