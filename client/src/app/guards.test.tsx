import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { RoleGuard } from "./guards";
import type { User } from "../api/types";

let mockUser: User | null = null;
vi.mock("../auth/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, status: mockUser ? "authed" : "anon" }),
}));

function renderGuard() {
  return render(
    <MemoryRouter initialEntries={["/team"]}>
      <Routes>
        <Route path="/team" element={<RoleGuard roles={["ADMIN"]}><div>admin-only</div></RoleGuard>} />
        <Route path="/requests" element={<div>customer-home</div>} />
        <Route path="/dashboard" element={<div>admin-home</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

const user = (role: User["role"]): User => ({
  id: "u", name: "X", email: "x@y.z", role, emailVerified: true, mustChangePassword: false, createdAt: new Date().toISOString(),
});

describe("RoleGuard", () => {
  beforeEach(() => { mockUser = null; });

  it("renders children for the allowed role", () => {
    mockUser = user("ADMIN");
    renderGuard();
    expect(screen.getByText("admin-only")).toBeInTheDocument();
  });

  it("redirects a wrong role to its own home", () => {
    mockUser = user("CUSTOMER");
    renderGuard();
    expect(screen.queryByText("admin-only")).not.toBeInTheDocument();
    expect(screen.getByText("customer-home")).toBeInTheDocument();
  });
});
