import type { Request, Response } from "express";
import * as requestsService from "./requests.service";
import { requireUser } from "../../middleware/authenticate";
import {
  validatedBody,
  validatedQuery,
  validatedParams,
} from "../../middleware/validate";
import {
  idempotencyKeySchema,
  type CreateRequestInput,
  type ListRequestsQuery,
  type ChangeStatusInput,
  type ChangeAssigneeInput,
  type IdParam,
} from "./requests.schemas";

export async function create(req: Request, res: Response) {
  const user = requireUser(res);
  const header = req.get("Idempotency-Key");
  const idempotencyKey = header ? idempotencyKeySchema.parse(header) : undefined;

  const { request, replayed } = await requestsService.createRequest({
    user,
    input: validatedBody<CreateRequestInput>(res),
    idempotencyKey,
  });
  // Replaying an idempotent create returns 200; a new create returns 201.
  res.status(replayed ? 200 : 201).json({ data: request });
}

export async function list(_req: Request, res: Response) {
  const user = requireUser(res);
  const { items, meta } = await requestsService.listRequests({
    user,
    query: validatedQuery<ListRequestsQuery>(res),
  });
  res.status(200).json({ data: items, meta });
}

export async function detail(_req: Request, res: Response) {
  const user = requireUser(res);
  const { id } = validatedParams<IdParam>(res);
  const data = await requestsService.getRequestDetail({ user, id });
  res.status(200).json({ data });
}

export async function changeStatus(_req: Request, res: Response) {
  const user = requireUser(res);
  const { id } = validatedParams<IdParam>(res);
  const data = await requestsService.changeStatus({
    user,
    id,
    input: validatedBody<ChangeStatusInput>(res),
  });
  res.status(200).json({ data });
}

export async function changeAssignee(_req: Request, res: Response) {
  const user = requireUser(res);
  const { id } = validatedParams<IdParam>(res);
  const data = await requestsService.changeAssignee({
    user,
    id,
    input: validatedBody<ChangeAssigneeInput>(res),
  });
  res.status(200).json({ data });
}
