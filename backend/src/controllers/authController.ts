import type { Request, Response } from "express";
import { AppError } from "../middleware/errorHandler.js";

export async function register(_req: Request, _res: Response): Promise<void> {
  throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented");
}
