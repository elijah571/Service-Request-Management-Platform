import type { Request, Response } from "express";
import * as dashboardService from "./dashboard.service";
import { requireUser } from "../../middleware/authenticate";

export async function summary(_req: Request, res: Response) {
  const data = await dashboardService.getSummary(requireUser(res));
  res.status(200).json({ data });
}
