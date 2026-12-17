import { Router } from "express";
import * as controller from "./dashboard.controller";
import { authenticate } from "../../middleware/authenticate";

export const dashboardRouter = Router();

// Counts, scoped by role. Any signed-in user; the scope decides what they see.
dashboardRouter.get("/summary", authenticate, controller.summary);
