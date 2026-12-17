import { Router } from "express";
import * as controller from "./auth.controller";
import { validate } from "../../middleware/validate";
import { authenticate } from "../../middleware/authenticate";
import { authRateLimiter } from "../../middleware/rateLimit";
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendEmailSchema,
  forgotPasswordSchema,
  verifyResetCodeSchema,
  resetPasswordSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from "./auth.schemas";

export const authRouter = Router();

// --- Registration + email verification (rate-limited, public) ---
authRouter.post("/register", authRateLimiter, validate({ body: registerSchema }), controller.register);
authRouter.post("/email/verify", authRateLimiter, validate({ body: verifyEmailSchema }), controller.verifyEmail);
authRouter.post("/email/resend", authRateLimiter, validate({ body: resendEmailSchema }), controller.resendEmail);

// --- Sign in / session ---
authRouter.post("/login", authRateLimiter, validate({ body: loginSchema }), controller.login);
authRouter.post("/refresh", authRateLimiter, controller.refresh);
authRouter.post("/logout", controller.logout);
authRouter.get("/me", authenticate, controller.me);

// --- Password reset (public, rate-limited) ---
authRouter.post("/password/forgot", authRateLimiter, validate({ body: forgotPasswordSchema }), controller.forgotPassword);
authRouter.post("/password/verify-code", authRateLimiter, validate({ body: verifyResetCodeSchema }), controller.verifyResetCode);
authRouter.post("/password/reset", authRateLimiter, validate({ body: resetPasswordSchema }), controller.resetPassword);

// --- Account (signed in) ---
authRouter.patch("/password", authenticate, validate({ body: changePasswordSchema }), controller.changePassword);
authRouter.delete("/account", authenticate, validate({ body: deleteAccountSchema }), controller.deleteAccount);
