import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";

export const bookEventSchema = z.object({
  tickets: z.number().int().min(1).max(2_147_483_647),
});

export async function book(_req: Request, _res: Response): Promise<void> {
  throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented");
}
