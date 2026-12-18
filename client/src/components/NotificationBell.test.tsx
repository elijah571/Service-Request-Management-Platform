import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../test/utils";
import { NotificationBell } from "./NotificationBell";

const { unreadCount, list, markRead } = vi.hoisted(() => ({
  unreadCount: vi.fn(),
  list: vi.fn(),
  markRead: vi.fn(),
}));
vi.mock("../api/endpoints/notifications", () => ({
  notificationsApi: {
    unreadCount: (...a: unknown[]) => unreadCount(...a),
    list: (...a: unknown[]) => list(...a),
    markRead: (...a: unknown[]) => markRead(...a),
  },
}));

const NOTIF = {
  id: "n1",
  type: "REQUEST_ASSIGNED" as const,
  message: "You were assigned SR-00042: Printer jams",
  requestId: "r-42",
  read: false,
  createdAt: new Date().toISOString(),
};

describe("NotificationBell", () => {
  beforeEach(() => {
    unreadCount.mockReset().mockResolvedValue({ count: 2 });
    list.mockReset().mockResolvedValue({
      data: [NOTIF],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1, unreadCount: 1 },
    });
    markRead.mockReset().mockResolvedValue({ updated: 1 });
  });

  it("shows the unread badge and reveals the feed when opened", async () => {
    renderWithProviders(<NotificationBell />);
    // The badge reflects the polled unread count.
    expect(await screen.findByText("2")).toBeInTheDocument();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /notifications, 2 unread/i }));
    expect(await screen.findByText(/You were assigned SR-00042/)).toBeInTheDocument();
  });

  it("marks everything read", async () => {
    renderWithProviders(<NotificationBell />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /notifications/i }));
    await user.click(await screen.findByRole("button", { name: /mark all read/i }));
    // React Query v5 passes a mutation-context object as the 2nd arg.
    await waitFor(() => expect(markRead).toHaveBeenCalledWith({ all: true }, expect.anything()));
  });
});
