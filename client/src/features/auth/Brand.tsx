export function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <img
        src="/logo.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="h-8 w-8 shrink-0 rounded-[8px] object-contain"
      />
      <span className="leading-tight">
        <span className={`block text-[15.5px] font-semibold ${onDark ? "text-white" : "text-ink"}`}>SRM Platform</span>
        <span className={`block text-[11.5px] ${onDark ? "text-rail-text" : "text-ink-3"}`}>Service requests</span>
      </span>
    </div>
  );
}
