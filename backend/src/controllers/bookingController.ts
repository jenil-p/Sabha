import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";
import { bookEvent, listMyBookings } from "../services/bookingService.js";
import {
  assertValidEventId,
  paginationQuerySchema,
} from "./eventController.js";

export const bookEventSchema = z.object({
  tickets: z.number().int().min(1).max(2_147_483_647),
});

export async function book(req: Request, res: Response): Promise<void> {
  const eventId = assertValidEventId(req.params.id);
  const { tickets } = bookEventSchema.parse(req.body);
  const booking = await bookEvent(req.user!.id, eventId, tickets);
  res.status(201).json({ booking });
}

export async function listMine(req: Request, res: Response): Promise<void> {
  const { page, limit } = paginationQuerySchema.parse(req.query);
  const result = await listMyBookings(req.user!.id, page, limit);
  res.status(200).json(result);
}

export async function cancel(_req: Request, _res: Response): Promise<void> {
  throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented");
}
