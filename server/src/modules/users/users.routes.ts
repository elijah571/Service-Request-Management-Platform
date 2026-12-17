import { Router } from "express";
import * as controller from "./users.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { listUsersQuery, createAgentSchema } from "./users.schemas";

export const usersRouter = Router();

// Admin only. Every route in this group is guarded, so new endpoints added here
// are protected by default.
usersRouter.use(authenticate, authorize("ADMIN"));

usersRouter.get("/", validate({ query: listUsersQuery }), controller.list);
usersRouter.post("/", validate({ body: createAgentSchema }), controller.create);
