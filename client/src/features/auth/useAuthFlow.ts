import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

// Reads an email passed via router state, persisting to sessionStorage so a
// reload keeps it (emails are never put in the URL).
export function useFlowEmail(key: string): string | null {
  const location = useLocation();
  const stateEmail = (location.state as { email?: string } | null)?.email;
  const [email] = useState<string | null>(() => {
    if (stateEmail) {
      try {
        sessionStorage.setItem(key, stateEmail);
      } catch {
        /* ignore */
      }
      return stateEmail;
    }
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  });
  return email;
}

// Countdown used by the "Resend in 0:42" lines.
export function useCountdown(initial: number) {
  const [remaining, setRemaining] = useState(initial);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    timer.current = window.setInterval(() => {
      setRemaining((r) => (r <= 1 ? 0 : r - 1));
    }, 1000);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, []);

  const reset = () => setRemaining(initial);
  return { remaining, reset };
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
