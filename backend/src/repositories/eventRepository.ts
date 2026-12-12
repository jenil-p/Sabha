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

export type UpdateEventInput = Omit<CreateEventInput, "seatsAvailable">;

export class EventNotFoundError extends Error {
  constructor() {
    super("Event not found");
  }
}

export class PastEventError extends Error {
  constructor() {
    super("Event has already started");
  }
}

export interface PaginationInput {
  page: number;
  limit: number;
}

export interface SearchEventsFilter {
  name?: string;
  venue?: string;
  category?: EventCategory;
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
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

export async function queryPaginatedUpcomingEvents(
  extraConditions: string[],
  params: unknown[],
  pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  const conditions = ["deleted_at IS NULL", "starts_at > now()", ...extraConditions];
  const whereClause = conditions.join(" AND ");

  const countResult = await pool.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total
     FROM events
     WHERE ${whereClause}`,
    params,
  );
  const total = countResult.rows[0]?.total ?? 0;

  const offset = (pagination.page - 1) * pagination.limit;
  const limitParamIndex = params.length + 1;
  const offsetParamIndex = params.length + 2;

  const rowsResult = await pool.query<EventRow>(
    `SELECT ${EVENT_RETURNING_COLUMNS}
     FROM events
     WHERE ${whereClause}
     ORDER BY starts_at ASC, id ASC
     LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}`,
    [...params, pagination.limit, offset],
  );

  const events = rowsResult.rows.map(mapEventRow);
  return buildPaginatedEventsResult(
    events,
    pagination.page,
    pagination.limit,
    total,
  );
}

export async function listUpcomingEvents(
  pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  return queryPaginatedUpcomingEvents([], [], pagination);
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function searchUpcomingEvents(
  filters: SearchEventsFilter,
  pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const addCondition = (
    sqlTemplate: (paramIndex: number) => string,
    value: unknown,
  ): void => {
    params.push(value);
    conditions.push(sqlTemplate(params.length));
  };

  if (filters.name !== undefined) {
    addCondition(
      (idx) => `name ILIKE $${idx} ESCAPE '\\'`,
      `%${escapeLikePattern(filters.name)}%`,
    );
  }
  if (filters.venue !== undefined) {
    addCondition(
      (idx) => `venue ILIKE $${idx} ESCAPE '\\'`,
      `%${escapeLikePattern(filters.venue)}%`,
    );
  }
  if (filters.category !== undefined) {
    addCondition((idx) => `category = $${idx}`, filters.category);
  }
  if (filters.from !== undefined) {
    addCondition((idx) => `starts_at >= $${idx}`, filters.from);
  }
  if (filters.to !== undefined) {
    addCondition((idx) => `starts_at <= $${idx}`, filters.to);
  }
  if (filters.minPrice !== undefined) {
    addCondition((idx) => `ticket_price >= $${idx}`, filters.minPrice);
  }
  if (filters.maxPrice !== undefined) {
    addCondition((idx) => `ticket_price <= $${idx}`, filters.maxPrice);
  }

  return queryPaginatedUpcomingEvents(conditions, params, pagination);
}

export async function resolveMissingOrPastEvent(id: string): Promise<never> {
  const existing = await pool.query<{
    deleted_at: Date | null;
    is_past: boolean;
  }>(
    `SELECT deleted_at, (starts_at <= now()) AS is_past
     FROM events
     WHERE id = $1`,
    [id],
  );
  const row = existing.rows[0];
  if (!row || row.deleted_at !== null) {
    throw new EventNotFoundError();
  }
  if (row.is_past) {
    throw new PastEventError();
  }
  throw new EventNotFoundError();
}

export async function updateEvent(
  id: string,
  input: UpdateEventInput,
): Promise<EventDto> {
  try {
    const result = await pool.query<EventRow>(
      `UPDATE events
       SET
         event_code = $1,
         name = $2,
         venue = $3,
         category = $4,
         starts_at = $5,
         ticket_price = $6,
         updated_at = now()
       WHERE id = $7
         AND deleted_at IS NULL
         AND starts_at > now()
       RETURNING ${EVENT_RETURNING_COLUMNS}`,
      [
        input.eventCode,
        input.name,
        input.venue,
        input.category,
        input.startsAt,
        input.ticketPrice,
        id,
      ],
    );

    if (result.rows.length === 0) {
      return await resolveMissingOrPastEvent(id);
    }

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

export async function addEventSeats(
  id: string,
  seats: number,
): Promise<EventDto> {
  const result = await pool.query<EventRow>(
    `UPDATE events
     SET
       seats_available = seats_available + $1,
       updated_at = now()
     WHERE id = $2
       AND deleted_at IS NULL
       AND starts_at > now()
     RETURNING ${EVENT_RETURNING_COLUMNS}`,
    [seats, id],
  );

  if (result.rows.length === 0) {
    return await resolveMissingOrPastEvent(id);
  }

  return mapEventRow(result.rows[0]);
}

export async function deleteEvent(id: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const lockResult = await client.query<{
      deleted_at: Date | null;
      is_past: boolean;
    }>(
      `SELECT deleted_at, (starts_at <= now()) AS is_past
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [id],
    );
    const eventRow = lockResult.rows[0];
    if (!eventRow || eventRow.deleted_at !== null) {
      throw new EventNotFoundError();
    }

    let returnedTickets = 0;
    if (!eventRow.is_past) {
      const cancelledResult = await client.query<{ tickets: number }>(
        `UPDATE bookings
         SET status = 'cancelled',
             cancelled_at = now()
         WHERE event_id = $1
           AND status = 'confirmed'
         RETURNING tickets`,
        [id],
      );
      returnedTickets = cancelledResult.rows.reduce(
        (sum, row) => sum + Number(row.tickets),
        0,
      );
    }

    await client.query(
      `UPDATE events
       SET deleted_at = now(),
           updated_at = now(),
           seats_available = seats_available + $2
       WHERE id = $1`,
      [id, returnedTickets],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
