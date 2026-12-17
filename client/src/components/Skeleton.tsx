import { useEffect, useState } from "react";

// Shows children only after 300 ms, so quick loads never flash a skeleton.
export function DelayedSkeleton({ rows = 5 }: { rows?: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 300);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="space-y-2" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 rounded-[10px] border border-line bg-surface px-4 py-3.5">
          <div className="h-3 w-20 rounded bg-[#E6ECE9]" />
          <div className="h-3 flex-1 rounded bg-[#EEF2F0]" />
          <div className="h-3 w-16 rounded bg-[#E6ECE9]" />
        </div>
      ))}
    </div>
  );
}
