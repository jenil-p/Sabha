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

export async function listBookingsByUser(
  _userId: string,
  _page: number,
  _limit: number,
): Promise<PaginatedBookingsResult> {
  throw new Error("Not implemented");
}

export class InsufficientSeatsError extends Error {
  constructor() {
    super("Not enough seats available");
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
