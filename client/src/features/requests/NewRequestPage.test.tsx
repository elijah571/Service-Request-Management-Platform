import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../test/utils";
import { NewRequestPage } from "./NewRequestPage";

const { create, listCategories } = vi.hoisted(() => ({ create: vi.fn(), listCategories: vi.fn() }));
vi.mock("../../api/endpoints/requests", () => ({ requestsApi: { create: (...a: unknown[]) => create(...a) } }));
vi.mock("../../api/endpoints/categories", () => ({ categoriesApi: { list: listCategories } }));

async function fillValid(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("option", { name: "HARDWARE" });
  await user.type(screen.getByLabelText("Title"), "Printer jams");
  await user.selectOptions(screen.getByLabelText("Category"), "HARDWARE");
  await user.type(screen.getByLabelText("What's happening?"), "It jams on every single page today.");
}

describe("NewRequestPage", () => {
  beforeEach(() => {
    create.mockReset();
    listCategories.mockReset().mockResolvedValue([{
      id: "HARDWARE", name: "HARDWARE", description: null, isActive: true,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }]);
  });

  it("validates required fields before submitting", async () => {
    renderWithProviders(<NewRequestPage />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Submit request" }));
    expect(await screen.findByText(/Add a title of at least 3 characters/i)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("reuses the same idempotency key across retries", async () => {
    create.mockRejectedValueOnce(new Error("network"));
    create.mockResolvedValueOnce({ id: "r1", reference: "SR-00001" });
    renderWithProviders(<NewRequestPage />);
    const user = userEvent.setup();

    await fillValid(user);
    await user.click(screen.getByRole("button", { name: "Submit request" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Submit request" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));

    const firstKey = create.mock.calls[0]![1];
    const secondKey = create.mock.calls[1]![1];
    expect(firstKey).toBeTruthy();
    expect(secondKey).toBe(firstKey);
  });
});
