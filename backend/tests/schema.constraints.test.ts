import { randomUUID } from "node:crypto";
import { DatabaseError, Pool } from "pg";
import { afterAll, describe, expect, it } from "vitest";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/tickets_test";

const pool = new Pool({
  connectionString: TEST_DATABASE_URL,
});

afterAll(async () => {
  await pool.end();
});

async function expectPgError(
  promise: Promise<unknown>,
  expectedCode: string,
  expectedConstraint: string,
): Promise<void> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }

  expect(caught).toBeInstanceOf(DatabaseError);
  const dbError = caught as DatabaseError;
  expect(
    { code: dbError.code, constraint: dbError.constraint },
    dbError.message,
  ).toEqual({
    code: expectedCode,
    constraint: expectedConstraint,
  });
}

async function insertValidUser(overrides?: {
  name?: string;
  email?: string;
  passwordHash?: string;
  role?: string;
}) {
  const unique = randomUUID();
  const email = overrides?.email ?? `user-${unique}@example.com`;
  const name = overrides?.name ?? "Test User";
  const passwordHash = overrides?.passwordHash ?? "hashed-password";

  if (overrides?.role !== undefined) {
    return pool.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [name, email, passwordHash, overrides.role],
    );
  }

  return pool.query(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [name, email, passwordHash],
  );
}

async function insertValidEvent(overrides?: {
  eventCode?: string;
  name?: string;
  venue?: string;
  category?: string;
  startsAt?: string;
  ticketPrice?: number;
  seatsAvailable?: number;
}) {
  const unique = randomUUID().slice(0, 8).toUpperCase();
  const eventCode = overrides?.eventCode ?? `EVT-${unique}`;
  const name = overrides?.name ?? "Concert Night";
  const venue = overrides?.venue ?? "Main Hall";
  const category = overrides?.category ?? "music";
  const startsAt = overrides?.startsAt ?? "2027-01-15T19:00:00Z";
  const ticketPrice = overrides?.ticketPrice ?? 49.99;
  const seatsAvailable = overrides?.seatsAvailable ?? 100;

  return pool.query(
    `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [eventCode, name, venue, category, startsAt, ticketPrice, seatsAvailable],
  );
}

describe("database schema constraints", () => {
  it("allows inserting a valid user, event, and booking", async () => {
    const userRes = await insertValidUser();
    const user = userRes.rows[0];
    expect(user.id).toBeTypeOf("string");
    expect(user.role).toBe("user");
    expect(user.created_at).toBeInstanceOf(Date);

    const eventRes = await insertValidEvent();
    const event = eventRes.rows[0];
    expect(event.id).toBeTypeOf("string");
    expect(event.deleted_at).toBeNull();
    expect(event.created_at).toBeInstanceOf(Date);
    expect(event.updated_at).toBeInstanceOf(Date);

    const bookingRes = await pool.query(
      `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [user.id, event.id, 2, 99.98, "confirmed"],
    );
    const booking = bookingRes.rows[0];
    expect(booking.id).toBeTypeOf("string");
    expect(booking.tickets).toBe(2);
    expect(booking.status).toBe("confirmed");
    expect(booking.booked_at).toBeInstanceOf(Date);
    expect(booking.cancelled_at).toBeNull();
  });

  describe("users constraints", () => {
    it("rejects duplicate email with 23505 (users_email_unique)", async () => {
      const email = `dup-${randomUUID()}@example.com`;
      await insertValidUser({ email });

      await expectPgError(
        insertValidUser({ email }),
        "23505",
        "users_email_unique",
      );
    });

    it("rejects non-lowercase email with 23514 (users_email_lowercase_check)", async () => {
      const email = `Upper-${randomUUID()}@example.com`;

      await expectPgError(
        insertValidUser({ email }),
        "23514",
        "users_email_lowercase_check",
      );
    });

    it("rejects invalid role with 23514 (users_role_check)", async () => {
      await expectPgError(
        insertValidUser({ role: "superadmin" }),
        "23514",
        "users_role_check",
      );
    });
  });

  describe("events constraints", () => {
    it("rejects duplicate event code with 23505 (events_event_code_unique)", async () => {
      const eventCode = `DUP-${randomUUID().slice(0, 8).toUpperCase()}`;
      await insertValidEvent({ eventCode });

      await expectPgError(
        insertValidEvent({ eventCode }),
        "23505",
        "events_event_code_unique",
      );
    });

    it("rejects non-uppercase event code with 23514 (events_event_code_uppercase_check)", async () => {
      const eventCode = `lower-${randomUUID().slice(0, 8)}`;

      await expectPgError(
        insertValidEvent({ eventCode }),
        "23514",
        "events_event_code_uppercase_check",
      );
    });

    it("rejects negative ticket_price with 23514 (events_ticket_price_check)", async () => {
      await expectPgError(
        insertValidEvent({ ticketPrice: -1 }),
        "23514",
        "events_ticket_price_check",
      );
    });

    it("rejects negative seats_available with 23514 (events_seats_available_check)", async () => {
      await expectPgError(
        insertValidEvent({ seatsAvailable: -5 }),
        "23514",
        "events_seats_available_check",
      );
    });
  });

  describe("bookings constraints", () => {
    it("rejects zero tickets with 23514 (bookings_tickets_check)", async () => {
      const userRes = await insertValidUser();
      const eventRes = await insertValidEvent();

      await expectPgError(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [userRes.rows[0].id, eventRes.rows[0].id, 0, 0, "confirmed"],
        ),
        "23514",
        "bookings_tickets_check",
      );
    });

    it("rejects negative total_price with 23514 (bookings_total_price_check)", async () => {
      const userRes = await insertValidUser();
      const eventRes = await insertValidEvent();

      await expectPgError(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [userRes.rows[0].id, eventRes.rows[0].id, 1, -10, "confirmed"],
        ),
        "23514",
        "bookings_total_price_check",
      );
    });

    it("rejects invalid status with 23514 (bookings_status_check)", async () => {
      const userRes = await insertValidUser();
      const eventRes = await insertValidEvent();

      await expectPgError(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [userRes.rows[0].id, eventRes.rows[0].id, 1, 50, "pending"],
        ),
        "23514",
        "bookings_status_check",
      );
    });

    it("rejects missing user_id foreign key with 23503 (bookings_user_id_fkey)", async () => {
      const eventRes = await insertValidEvent();
      const missingUserId = randomUUID();

      await expectPgError(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [missingUserId, eventRes.rows[0].id, 1, 50, "confirmed"],
        ),
        "23503",
        "bookings_user_id_fkey",
      );
    });

    it("rejects missing event_id foreign key with 23503 (bookings_event_id_fkey)", async () => {
      const userRes = await insertValidUser();
      const missingEventId = randomUUID();

      await expectPgError(
        pool.query(
          `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [userRes.rows[0].id, missingEventId, 1, 50, "confirmed"],
        ),
        "23503",
        "bookings_event_id_fkey",
      );
    });
  });
});
