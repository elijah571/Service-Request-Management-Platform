import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../test/utils";
import { DeleteAccountDialog, parseDeleteError } from "./DeleteAccountDialog";
import { ApiError } from "../../api/client";

vi.mock("../../api/endpoints/auth", () => ({ authApi: { deleteAccount: vi.fn() } }));
vi.mock("../../auth/AuthContext", () => ({ useAuth: () => ({ setUser: vi.fn() }) }));

describe("parseDeleteError", () => {
  it("extracts the active-request count from a 409 HAS_ACTIVE_REQUESTS", () => {
    const err = new ApiError(409, "HAS_ACTIVE_REQUESTS", "You have open requests", { error: { details: { count: 3 } } });
    expect(parseDeleteError(err)).toEqual({ activeCount: 3 });
  });

  it("maps a wrong password to a field error", () => {
    const err = new ApiError(400, "INVALID_CURRENT_PASSWORD", "wrong");
    expect(parseDeleteError(err)).toEqual({ fieldError: "That password is incorrect." });
  });

  it("ignores unrelated errors", () => {
    expect(parseDeleteError(new Error("boom"))).toEqual({});
  });
});

describe("DeleteAccountDialog", () => {
  it("renders the confirmation dialog with a password field", () => {
    renderWithProviders(<DeleteAccountDialog open onOpenChange={() => {}} />);
    expect(screen.getByText("Delete your account?")).toBeInTheDocument();
    expect(screen.getByLabelText(/Enter your password/i)).toBeInTheDocument();
    // The confirm button is disabled until a password is entered.
    expect(screen.getByRole("button", { name: "Delete account" })).toBeDisabled();
  });
});
