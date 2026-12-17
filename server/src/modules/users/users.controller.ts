import type { Request, Response } from "express";
import * as usersService from "./users.service";
import { validatedBody, validatedQuery } from "../../middleware/validate";
import type { CreateAgentInput, ListUsersQuery } from "./users.schemas";

export async function list(_req: Request, res: Response) {
  const { role } = validatedQuery<ListUsersQuery>(res);
  const users = await usersService.listStaff(role);
  res.status(200).json({ data: users });
}

export async function create(_req: Request, res: Response) {
  const user = await usersService.createAgent(validatedBody<CreateAgentInput>(res));
  res.status(201).json({ data: user });
}
