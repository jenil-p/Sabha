import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";

export const EVENT_CATEGORIES = [
  "concert",
  "conference",
  "sports",
  "theatre",
  "other",
] as const;

export const eventEditableFieldsSchema = z.object({
  eventCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(3)
    .max(32)
    .regex(/^[A-Z0-9-]+$/, "eventCode must contain only A-Z, 0-9, or -"),
  name: z.string().trim().min(1).max(200),
  venue: z.string().trim().min(1).max(200),
  category: z.enum(EVENT_CATEGORIES),
  startsAt: z
    .string()
    .datetime({ offset: true })
    .refine((value) => Date.parse(value) > Date.now(), {
      message: "startsAt must be in the future",
    }),
  ticketPrice: z.number().int().min(0).max(1_000_000),
});

export const createEventSchema = eventEditableFieldsSchema.extend({
  seatsAvailable: z.number().int().min(0).max(100_000),
});

export async function create(_req: Request, _res: Response): Promise<void> {
  throw new AppError(501, "NOT_IMPLEMENTED", "Not implemented");
}
