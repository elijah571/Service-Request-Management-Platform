import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./client";
import { api } from "./rtkApi";
import { createAppStore } from "../app/store";

const { login } = vi.hoisted(() => ({ login: vi.fn() }));

vi.mock("./endpoints/auth", () => ({
  authApi: {
    register: vi.fn(),
    verifyEmail: vi.fn(),
    resendEmail: vi.fn(),
    login: (...args: unknown[]) => login(...args),
    logout: vi.fn(),
    me: vi.fn(),
    forgotPassword: vi.fn(),
    verifyResetCode: vi.fn(),
    resetPassword: vi.fn(),
    changePassword: vi.fn(),
    deleteAccount: vi.fn(),
  },
}));

afterEach(() => {
  login.mockReset();
});

describe("RTK Query API", () => {
  it("stores serializable API errors and preserves their fields for mutation callers", async () => {
    const error = new ApiError(403, "EMAIL_NOT_VERIFIED", "Verify your email");
    login.mockRejectedValue(error);
    const store = createAppStore();
    const args = {
      email: "customer@example.com",
      password: "password",
    };

    const result = await store.dispatch(api.endpoints.login.initiate(args));
    const resultError = "error" in result ? result.error : undefined;
    expect(resultError).toEqual({
      name: "ApiError",
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
      message: "Verify your email",
    });
    expect(resultError).not.toBeInstanceOf(Error);

    await expect(
      store.dispatch(api.endpoints.login.initiate(args)).unwrap(),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 403,
      code: "EMAIL_NOT_VERIFIED",
      message: "Verify your email",
    });
  });
});
