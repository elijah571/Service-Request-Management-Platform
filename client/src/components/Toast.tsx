import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import * as RToast from "@radix-ui/react-toast";
import { Icon } from "./Icon";
import { cn } from "../lib/cn";

interface ToastOptions {
  message: string;
  tone?: "default" | "error";
  action?: { label: string; onClick: () => void };
}

interface ToastItem extends ToastOptions {
  id: number;
}

const ToastContext = createContext<(o: ToastOptions) => void>(() => {});

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((o: ToastOptions) => {
    setItems((prev) => [...prev, { ...o, id: Date.now() + Math.floor(prev.length) }]);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      <RToast.Provider duration={5000} swipeDirection="right">
        {children}
        {items.map((t) => (
          <RToast.Root
            key={t.id}
            onOpenChange={(open) => {
              if (!open) setItems((prev) => prev.filter((i) => i.id !== t.id));
            }}
            className={cn(
              "flex items-center gap-2.5 rounded-[9px] px-3.5 py-3 text-[13.5px] text-white shadow-[0_12px_28px_rgba(21,48,42,0.22)]",
              t.tone === "error" ? "bg-[#7F1934]" : "bg-ink",
            )}
          >
            <span style={{ color: t.tone === "error" ? "#fff" : "var(--color-accent-ok)" }}>
              <Icon name={t.tone === "error" ? "triangle-alert" : "circle-check"} size={17} />
            </span>
            <RToast.Title className="flex-1">{t.message}</RToast.Title>
            {t.action && (
              <RToast.Action altText={t.action.label} asChild>
                <button onClick={t.action.onClick} className="font-medium text-white underline underline-offset-2">
                  {t.action.label}
                </button>
              </RToast.Action>
            )}
          </RToast.Root>
        ))}
        <RToast.Viewport className="fixed bottom-6 right-6 z-[60] flex w-80 flex-col gap-2 outline-none" />
      </RToast.Provider>
    </ToastContext.Provider>
  );
}
