import { DatabaseError } from "pg";
import { pool } from "../db/pool.js";

export type EventCategory =
  | "concert"
  | "conference"
  | "sports"
  | "theatre"
  | "other";

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export interface PaginationInput {
  page: number;
  limit: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedEventsResult {
  events: EventDto[];
  pagination: PaginationMeta;
}

export function buildPaginatedEventsResult(
  events: EventDto[],
  page: number,
  limit: number,
  total: number,
): PaginatedEventsResult {
  return {
    events,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function listUpcomingEvents(
  _pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  throw new Error("Not implemented");
}

export class DuplicateEventCodeError extends Error {
  constructor() {
    super("Event code already exists");
  }
}

interface EventRow {
  id: string;
  event_code: string;
  name: string;
  venue: string;
  category: EventCategory;
  starts_at: Date;
  ticket_price: number;
  seats_available: number;
  created_at: Date;
  updated_at: Date;
}

const EVENT_RETURNING_COLUMNS = `
  id,
  event_code,
  name,
  venue,
  category,
  starts_at,
  ticket_price,
  seats_available,
  created_at,
  updated_at
`;

function mapEventRow(row: EventRow): EventDto {
  return {
    id: row.id,
    eventCode: row.event_code,
    name: row.name,
    venue: row.venue,
    category: row.category,
    startsAt: row.starts_at,
    ticketPrice: Number(row.ticket_price),
    seatsAvailable: Number(row.seats_available),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createEvent(input: CreateEventInput): Promise<EventDto> {
  try {
    const result = await pool.query<EventRow>(
      `INSERT INTO events (
         event_code,
         name,
         venue,
         category,
         starts_at,
         ticket_price,
         seats_available
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING ${EVENT_RETURNING_COLUMNS}`,
      [
        input.eventCode,
        input.name,
        input.venue,
        input.category,
        input.startsAt,
        input.ticketPrice,
        input.seatsAvailable,
      ],
    );
    return mapEventRow(result.rows[0]);
  } catch (error) {
    if (
      error instanceof DatabaseError &&
      error.code === "23505" &&
      error.constraint === "events_event_code_unique"
    ) {
      throw new DuplicateEventCodeError();
    }
    throw error;
  }
}
