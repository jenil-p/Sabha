import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";
import { registerUser } from "../services/authService.js";

const registerSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
});

export async function register(req: Request, res: Response): Promise<void> {
  const input = registerSchema.parse(req.body);
  const result = await registerUser(input);
  res.status(201).json(result);
}

export async function login(_req: Request, _res: Response): Promise<void> {
  throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented");
}
