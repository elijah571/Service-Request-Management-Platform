import { Router } from "express";
import { authRouter } from "./modules/auth/auth.routes";
import { usersRouter } from "./modules/users/users.routes";
import { requestsRouter } from "./modules/requests/requests.routes";
import { dashboardRouter } from "./modules/dashboard/dashboard.routes";

// Everything under /api/v1. Health and readiness live outside the version
// prefix (mounted directly on /api in app.ts).
export const apiV1Router = Router();

apiV1Router.use("/auth", authRouter);
apiV1Router.use("/users", usersRouter);
apiV1Router.use("/requests", requestsRouter);
apiV1Router.use("/dashboard", dashboardRouter);
