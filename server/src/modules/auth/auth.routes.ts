import { Router } from "express";
import * as controller from "./auth.controller";
import { validate } from "../../middleware/validate";
import { authenticate } from "../../middleware/authenticate";
import { authRateLimiter } from "../../middleware/rateLimit";
import { registerSchema, loginSchema } from "./auth.schemas";

export const authRouter = Router();

// Public, rate-limited. Register and login set the access + refresh cookies.
authRouter.post(
  "/register",
  authRateLimiter,
  validate({ body: registerSchema }),
  controller.register,
);
authRouter.post(
  "/login",
  authRateLimiter,
  validate({ body: loginSchema }),
  controller.login,
);

// Use the refresh cookie (scoped to /api/v1/auth), not the access token.
authRouter.post("/refresh", authRateLimiter, controller.refresh);
authRouter.post("/logout", controller.logout);

// Current user. Requires a valid access token.
authRouter.get("/me", authenticate, controller.me);
