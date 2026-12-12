import { pool } from "../db/pool.js";
import { EventNotFoundError, PastEventError } from "./eventRepository.js";

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  bookedAt: Date;
  cancelledAt: Date | null;
}

export interface BookingEventSummary {
  id: string;
  name: string;
  venue: string;
  startsAt: Date;
  ticketPrice: number;
  deleted: boolean;
}

export interface MyBookingItemDto extends BookingDto {
  canCancel: boolean;
  event: BookingEventSummary;
}

export interface PaginatedBookingsResult {
  bookings: MyBookingItemDto[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface MyBookingQueryRow {
  total: number;
  id: string | null;
  user_id: string | null;
  event_id: string | null;
  tickets: number | null;
  total_price: string | null;
  status: "confirmed" | "cancelled" | null;
  booked_at: Date | null;
  cancelled_at: Date | null;
  can_cancel: boolean | null;
  event_name: string | null;
  event_venue: string | null;
  event_starts_at: Date | null;
  event_ticket_price: number | null;
  event_deleted: boolean | null;
}

export async function listBookingsByUser(
  userId: string,
  page: number,
  limit: number,
): Promise<PaginatedBookingsResult> {
  const offset = (page - 1) * limit;
  const result = await pool.query<MyBookingQueryRow>(
    `WITH caller_bookings AS (
       SELECT
         b.id,
         b.user_id,
         b.event_id,
         b.tickets,
         b.total_price,
         b.status,
         b.booked_at,
         b.cancelled_at,
         (b.status = 'confirmed' AND e.deleted_at IS NULL AND e.starts_at > now()) AS can_cancel,
         e.name AS event_name,
         e.venue AS event_venue,
         e.starts_at AS event_starts_at,
         e.ticket_price AS event_ticket_price,
         (e.deleted_at IS NOT NULL) AS event_deleted
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1
     ),
     total_count AS (
       SELECT COUNT(*)::int AS total FROM caller_bookings
     )
     SELECT
       tc.total,
       cb.*
     FROM total_count tc
     LEFT JOIN LATERAL (
       SELECT *
       FROM caller_bookings
       ORDER BY booked_at DESC, id DESC
       LIMIT $2 OFFSET $3
     ) cb ON true
     ORDER BY cb.booked_at DESC NULLS LAST, cb.id DESC NULLS LAST`,
    [userId, limit, offset],
  );

  const total = result.rows[0]?.total ?? 0;
  const bookings: MyBookingItemDto[] = result.rows
    .filter((row): row is MyBookingQueryRow & { id: string } => row.id !== null)
    .map((row) => ({
      id: row.id,
      userId: row.user_id!,
      eventId: row.event_id!,
      tickets: Number(row.tickets),
      totalPrice: Number(row.total_price),
      status: row.status!,
      bookedAt: row.booked_at!,
      cancelledAt: row.cancelled_at,
      canCancel: Boolean(row.can_cancel),
      event: {
        id: row.event_id!,
        name: row.event_name!,
        venue: row.event_venue!,
        startsAt: row.event_starts_at!,
        ticketPrice: Number(row.event_ticket_price),
        deleted: Boolean(row.event_deleted),
      },
    }));

  return {
    bookings,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    },
  };
}

export async function cancelBooking(
  bookingId: string,
  userId: string,
): Promise<BookingDto> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const lookupResult = await client.query<{ event_id: string }>(
      `SELECT event_id
       FROM bookings
       WHERE id = $1`,
      [bookingId],
    );
    const lookupRow = lookupResult.rows[0];
    if (!lookupRow) {
      throw new BookingNotFoundError();
    }

    // Lock event row before booking row to match DELETE /api/events/:id lock order.
    const eventLockResult = await client.query<{
      deleted_at: Date | null;
      is_past: boolean;
    }>(
      `SELECT deleted_at, (starts_at <= now()) AS is_past
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [lookupRow.event_id],
    );
    const eventRow = eventLockResult.rows[0];

    const bookingLockResult = await client.query<BookingRow>(
      `SELECT ${BOOKING_RETURNING_COLUMNS}
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId],
    );
    const bookingRow = bookingLockResult.rows[0];
    if (!bookingRow) {
      throw new BookingNotFoundError();
    }

    if (bookingRow.user_id !== userId) {
      throw new ForbiddenBookingAccessError();
    }

    if (bookingRow.status === "cancelled") {
      throw new BookingAlreadyCancelledError();
    }

    if (eventRow?.is_past) {
      throw new PastEventError();
    }

    if (eventRow?.deleted_at !== null) {
      throw new BookingAlreadyCancelledError();
    }

    const updatedBookingResult = await client.query<BookingRow>(
      `UPDATE bookings
       SET status = 'cancelled',
           cancelled_at = now()
       WHERE id = $1
         AND status = 'confirmed'
       RETURNING ${BOOKING_RETURNING_COLUMNS}`,
      [bookingId],
    );

    if (updatedBookingResult.rows.length === 0) {
      throw new BookingAlreadyCancelledError();
    }

    await client.query(
      `UPDATE events
       SET seats_available = seats_available + $2,
           updated_at = now()
       WHERE id = $1`,
      [lookupRow.event_id, Number(bookingRow.tickets)],
    );

    await client.query("COMMIT");
    return mapBookingRow(updatedBookingResult.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export class InsufficientSeatsError extends Error {
  constructor() {
    super("Not enough seats available");
  }
}

export class BookingNotFoundError extends Error {
  constructor() {
    super("Booking not found");
  }
}

export class ForbiddenBookingAccessError extends Error {
  constructor() {
    super("You do not have permission to access this booking");
  }
}

export class BookingAlreadyCancelledError extends Error {
  constructor() {
    super("Booking is already cancelled");
  }
}

interface BookingRow {
  id: string;
  user_id: string;
  event_id: string;
  tickets: number;
  total_price: string;
  status: "confirmed" | "cancelled";
  booked_at: Date;
  cancelled_at: Date | null;
}

const BOOKING_RETURNING_COLUMNS = `
  id,
  user_id,
  event_id,
  tickets,
  total_price,
  status,
  booked_at,
  cancelled_at
`;

function mapBookingRow(row: BookingRow): BookingDto {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    tickets: Number(row.tickets),
    totalPrice: Number(row.total_price),
    status: row.status,
    bookedAt: row.booked_at,
    cancelledAt: row.cancelled_at,
  };
}

export async function createBooking(
  userId: string,
  eventId: string,
  tickets: number,
): Promise<BookingDto> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const updateResult = await client.query<{ ticket_price: number }>(
      `UPDATE events
       SET seats_available = seats_available - $1,
           updated_at = now()
       WHERE id = $2
         AND deleted_at IS NULL
         AND starts_at > now()
         AND seats_available >= $1
       RETURNING ticket_price`,
      [tickets, eventId],
    );

    if (updateResult.rows.length === 0) {
      const checkResult = await client.query<{
        deleted_at: Date | null;
        is_past: boolean;
      }>(
        `SELECT deleted_at, (starts_at <= now()) AS is_past
         FROM events
         WHERE id = $1`,
        [eventId],
      );
      const row = checkResult.rows[0];
      if (!row || row.deleted_at !== null) {
        throw new EventNotFoundError();
      }
      if (row.is_past) {
        throw new PastEventError();
      }
      throw new InsufficientSeatsError();
    }

    const ticketPrice = updateResult.rows[0].ticket_price;
    const insertResult = await client.query<BookingRow>(
      `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
       VALUES ($1, $2, $3::integer, $4::bigint * $3::integer, 'confirmed')
       RETURNING ${BOOKING_RETURNING_COLUMNS}`,
      [userId, eventId, tickets, ticketPrice],
    );

    await client.query("COMMIT");
    return mapBookingRow(insertResult.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
