// Rotates the session. Exactly one refresh runs at a time within the tab
// (shared promise) and across tabs (Web Locks). Concurrent 401s all await the
// same rotation rather than racing it (which would trigger reuse detection).
let inFlight: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const res = await fetch("/api/v1/auth/refresh", {
    method: "POST",
    credentials: "same-origin",
  });
  return res.ok;
}

export function refreshSession(): Promise<boolean> {
  if (!inFlight) {
    const run = () =>
      "locks" in navigator
        ? navigator.locks.request("srm-refresh", doRefresh)
        : doRefresh();
    inFlight = Promise.resolve(run()).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}
