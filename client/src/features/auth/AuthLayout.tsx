import type { ReactNode } from "react";
import { Brand } from "./Brand";

const DEMO_STAYS = [
  { label: "Open", sub: "7 min", color: "var(--color-open)", bold: false },
  { label: "In progress", sub: "2 h 18 min", color: "var(--color-progress)", bold: false },
  { label: "On hold", sub: "23 h 25 min", color: "var(--color-hold)", bold: true },
  { label: "Resolved", sub: "Now", color: "var(--color-resolved)", bold: false },
];

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen bg-surface">
      {/* Left promo panel, hidden below 900px */}
      <div className="hidden flex-1 flex-col justify-between bg-ink p-12 min-[900px]:flex lg:p-14">
        <Brand onDark />
        <div className="max-w-[440px]">
          <h2 className="text-[34px] font-semibold leading-tight text-white">Every request, tracked from report to fix.</h2>
          <p className="mt-4 text-[15px] leading-relaxed text-rail-text">
            Report a problem, follow each step, and confirm when it's fixed. No phone calls to chase an update.
          </p>
          <div className="mt-8 rounded-[12px] border border-white/10 bg-white/5 p-[18px]">
            <div className="font-mono text-[12px] text-rail-text">SR-00042</div>
            <div className="mt-1 font-semibold text-white">Garki branch: no internet, cannot sell</div>
            <div className="mt-4 flex gap-1">
              {DEMO_STAYS.map((s) => (
                <div key={s.label} className="flex-1">
                  <div className="h-2 rounded-[2px]" style={{ background: s.color }} />
                  <div className="mt-2 text-[12px] font-semibold text-white">{s.label}</div>
                  <div className={s.bold ? "text-[11px] font-semibold text-white" : "text-[11px] text-rail-text"}>{s.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right form panel */}
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-[380px]">{children}</div>
      </div>
    </div>
  );
}
