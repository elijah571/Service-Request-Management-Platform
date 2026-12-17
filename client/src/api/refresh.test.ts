import { describe, it, expect, vi, afterEach } from "vitest";
import { refreshSession } from "./refresh";

afterEach(() => vi.unstubAllGlobals());

describe("refreshSession", () => {
  it("runs a single refresh for concurrent callers", async () => {
    const fetchMock = vi.fn(
      () => new Promise((resolve) => setTimeout(() => resolve({ ok: true } as Response), 20)),
    );
    vi.stubGlobal("fetch", fetchMock);
    // Ensure the Web Locks branch is not taken in jsdom.
    vi.stubGlobal("navigator", {});

    const [a, b, c] = await Promise.all([refreshSession(), refreshSession(), refreshSession()]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect([a, b, c]).toEqual([true, true, true]);
  });

  it("reports failure when the refresh call is not ok", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false }) as Response));
    vi.stubGlobal("navigator", {});
    expect(await refreshSession()).toBe(false);
  });
});
