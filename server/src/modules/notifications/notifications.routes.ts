import { Router } from "express";
import * as controller from "./notifications.controller";
import { validate } from "../../middleware/validate";
import { listNotificationsQuery, markReadSchema } from "./notifications.schemas";

export const notificationsRouter = Router();

// All routes require a signed-in user (enforced by the /api/v1 gate) and are
// scoped to that user inside the service.
notificationsRouter.get("/", validate({ query: listNotificationsQuery }), controller.list);
notificationsRouter.get("/unread-count", controller.unreadCount);
notificationsRouter.patch("/read", validate({ body: markReadSchema }), controller.markRead);
