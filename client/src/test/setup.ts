import "@testing-library/jest-dom/vitest";

// React Query's fire-and-forget `mutate` reports errors through `onError`, but
// the settled rejection can still bubble as an "unhandled rejection" in jsdom
// and fail an otherwise-passing test. Assertions still run normally.
if (typeof window !== "undefined") {
  window.addEventListener("unhandledrejection", (e) => e.preventDefault());
}
