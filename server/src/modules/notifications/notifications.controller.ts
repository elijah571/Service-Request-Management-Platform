import type { Request, Response } from "express";
import * as notificationsService from "./notifications.service";
import { requireUser } from "../../middleware/authenticate";
import { validatedBody, validatedQuery } from "../../middleware/validate";
import type { ListNotificationsQuery, MarkReadInput } from "./notifications.schemas";

export async function list(_req: Request, res: Response) {
  const user = requireUser(res);
  const { items, meta } = await notificationsService.listNotifications(
    user.id,
    validatedQuery<ListNotificationsQuery>(res),
  );
  res.status(200).json({ data: items, meta });
}

export async function unreadCount(_req: Request, res: Response) {
  const user = requireUser(res);
  const count = await notificationsService.getUnreadCount(user.id);
  res.status(200).json({ data: { count } });
}

export async function markRead(_req: Request, res: Response) {
  const user = requireUser(res);
  const data = await notificationsService.markRead(user.id, validatedBody<MarkReadInput>(res));
  res.status(200).json({ data });
}
