import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "../../lib/cn";

const LEN = 6;

export function CodeInput({
  value,
  onChange,
  onComplete,
  error,
  disabled,
}: {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = value.padEnd(LEN).split("").slice(0, LEN);

  function setDigit(i: number, d: string) {
    const next = digits.map((c, idx) => (idx === i ? d : c)).join("").replace(/\s/g, "");
    onChange(next);
    if (d && i < LEN - 1) refs.current[i + 1]?.focus();
    if (next.length === LEN && !next.includes(" ")) onComplete?.(next);
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[i]?.trim() && i > 0) {
      refs.current[i - 1]?.focus();
    }
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, LEN);
    if (!text) return;
    e.preventDefault();
    onChange(text);
    if (text.length === LEN) {
      refs.current[LEN - 1]?.focus();
      onComplete?.(text);
    } else {
      refs.current[text.length]?.focus();
    }
  }

  return (
    <div>
      <div className="flex gap-2" onPaste={onPaste}>
        {Array.from({ length: LEN }).map((_, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={1}
            disabled={disabled}
            aria-label={`Digit ${i + 1} of ${LEN}`}
            aria-invalid={!!error}
            value={digits[i]?.trim() ?? ""}
            onChange={(e) => setDigit(i, e.target.value.replace(/\D/g, "").slice(-1))}
            onKeyDown={(e) => onKeyDown(i, e)}
            className={cn(
              "h-14 w-12 rounded-lg border bg-surface text-center text-[22px] font-semibold text-ink outline-none focus:border-ink",
              error ? "border-cancelled" : "border-line",
            )}
          />
        ))}
      </div>
      {error && <p className="mt-2 text-[12.5px] text-cancelled-text">{error}</p>}
    </div>
  );
}
