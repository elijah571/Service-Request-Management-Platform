import { Router } from "express";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { requestsRouter } from "./modules/requests/requests.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";
import { categoriesRouter } from "./modules/categories/categories.routes";
import { notificationsRouter } from "./modules/notifications/notifications.routes";
import { authenticate } from "./middleware/authenticate";
import { globalRateLimiter } from "./middleware/rateLimit";

// Everything under /api/v1. Health and readiness live outside the version
// prefix (mounted directly on /api in app.ts).
export const apiV1Router = Router();

// Explicit public-route allowlist. Every other endpoint added under /api/v1
// authenticates by default before it reaches a feature router.
const PUBLIC_ROUTES = new Set([
  "POST /auth/register",
  "POST /auth/email/verify",
  "POST /auth/email/resend",
  "POST /auth/login",
  "POST /auth/refresh",
  "POST /auth/logout",
  "POST /auth/password/forgot",
  "POST /auth/password/verify-code",
  "POST /auth/password/reset",
]);

apiV1Router.use(globalRateLimiter);
apiV1Router.use((req, res, next) => {
  if (PUBLIC_ROUTES.has(`${req.method} ${req.path}`)) return next();
  return authenticate(req, res, next);
});

apiV1Router.use("/auth", authRouter);
apiV1Router.use("/users", usersRouter);
apiV1Router.use("/requests", requestsRouter);
apiV1Router.use("/categories", categoriesRouter);
apiV1Router.use("/dashboard", dashboardRouter);
apiV1Router.use("/notifications", notificationsRouter);
