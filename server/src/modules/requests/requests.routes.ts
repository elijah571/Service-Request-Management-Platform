import { Router } from "express";
import * as controller from "./requests.controller";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import {
  createRequestSchema,
  listRequestsQuery,
  idParamSchema,
  changeStatusSchema,
  changeAssigneeSchema,
} from "./requests.schemas";

export const requestsRouter = Router();

// Everything here requires a valid identity; scope + policy decide the rest.
requestsRouter.use(authenticate);

// Only customers submit requests.
requestsRouter.post(
  "/",
  authorize("CUSTOMER"),
  validate({ body: createRequestSchema }),
  controller.create,
);

// Listing is scoped per role inside the service.
requestsRouter.get("/", validate({ query: listRequestsQuery }), controller.list);

requestsRouter.get(
  "/:id",
  validate({ params: idParamSchema }),
  controller.detail,
);

// Status change: owner, assignee or admin, per the transition table.
requestsRouter.patch(
  "/:id/status",
  validate({ params: idParamSchema, body: changeStatusSchema }),
  controller.changeStatus,
);

// Assignment: admin only.
requestsRouter.patch(
  "/:id/assignee",
  authorize("ADMIN"),
  validate({ params: idParamSchema, body: changeAssigneeSchema }),
  controller.changeAssignee,
);
