import type { Request, Response } from "express";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";
import {
  addEventSeats,
  createEvent,
  deleteEvent,
  listUpcomingEvents,
  searchUpcomingEvents,
  updateEvent,
} from "../services/eventService.js";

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

export const updateEventSchema = eventEditableFieldsSchema.extend({
  seatsAvailable: z.never().optional(),
});

export const addSeatsSchema = z.object({
  seats: z.number().int().min(1).max(100_000),
});

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertValidUuid(
  id: string | string[] | undefined,
  code: string,
  message: string,
): string {
  if (typeof id !== "string" || !UUID_REGEX.test(id)) {
    throw new AppError(404, code, message);
  }
  return id;
}

export function assertValidEventId(id: string | string[] | undefined): string {
  return assertValidUuid(id, "EVENT_NOT_FOUND", "Event not found");
}

function parsePositiveIntQueryParam(defaultValue: number, max?: number) {
  return z.preprocess(
    (val) => (val === undefined ? defaultValue : val),
    z
      .union([
        z.number(),
        z
          .string()
          .trim()
          .regex(/^\d+$/, "Must be a positive integer")
          .transform((value) => Number(value)),
      ])
      .refine((n) => Number.isInteger(n) && n >= 1, {
        message: "Must be an integer >= 1",
      })
      .refine((n) => max === undefined || n <= max, {
        message: `Must be <= ${max}`,
      }),
  );
}

export const paginationQuerySchema = z.object({
  page: parsePositiveIntQueryParam(1),
  limit: parsePositiveIntQueryParam(50, 50),
});

function emptyStringToUndefined(value: unknown): unknown {
  if (typeof value === "string" && value.trim() === "") {
    return undefined;
  }
  return value;
}

function optionalPriceQueryParam() {
  return z.preprocess(
    emptyStringToUndefined,
    z
      .string()
      .trim()
      .regex(/^\d+$/, "Must be a non-negative integer")
      .transform(Number)
      .refine((n) => Number.isInteger(n) && n >= 0 && n <= 1_000_000, {
        message: "Must be between 0 and 1000000",
      })
      .optional(),
  );
}

export const searchEventsQuerySchema = paginationQuerySchema
  .extend({
    name: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(1).optional(),
    ),
    venue: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(1).optional(),
    ),
    category: z.preprocess(
      emptyStringToUndefined,
      z.enum(EVENT_CATEGORIES).optional(),
    ),
    from: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().datetime({ offset: true }).optional(),
    ),
    to: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().datetime({ offset: true }).optional(),
    ),
    minPrice: optionalPriceQueryParam(),
    maxPrice: optionalPriceQueryParam(),
  })
  .superRefine((data, ctx) => {
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["minPrice"],
        message: "minPrice cannot be greater than maxPrice",
      });
    }

    if (
      data.from !== undefined &&
      data.to !== undefined &&
      Date.parse(data.from) > Date.parse(data.to)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["from"],
        message: "from cannot be after to",
      });
    }
  });

export async function create(req: Request, res: Response): Promise<void> {
  const input = createEventSchema.parse(req.body);
  const event = await createEvent(input);
  res.status(201).json({ event });
}

export async function list(req: Request, res: Response): Promise<void> {
  const pagination = paginationQuerySchema.parse(req.query);
  const result = await listUpcomingEvents(pagination);
  res.status(200).json(result);
}

export async function search(req: Request, res: Response): Promise<void> {
  const { page, limit, ...filters } = searchEventsQuerySchema.parse(req.query);
  const result = await searchUpcomingEvents(filters, { page, limit });
  res.status(200).json(result);
}

export async function update(req: Request, res: Response): Promise<void> {
  const id = assertValidEventId(req.params.id);
  const input = updateEventSchema.parse(req.body);
  const event = await updateEvent(id, input);
  res.status(200).json({ event });
}

export async function addSeats(req: Request, res: Response): Promise<void> {
  const id = assertValidEventId(req.params.id);
  const { seats } = addSeatsSchema.parse(req.body);
  const event = await addEventSeats(id, seats);
  res.status(200).json({ event });
}

export async function remove(req: Request, res: Response): Promise<void> {
  const id = assertValidEventId(req.params.id);
  await deleteEvent(id);
  res.status(204).send();
}
