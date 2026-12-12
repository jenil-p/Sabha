import { randomUUID } from "node:crypto";
import { DatabaseError, Pool } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/tickets_test";

const testPool = new Pool({
  connectionString: TEST_DATABASE_URL,
});

describe("integer INR price migration", () => {
  beforeAll(async () => {
    const dbCheck = await testPool.query<{ current_database: string }>(
      "SELECT current_database() AS current_database",
    );
    expect(dbCheck.rows[0]?.current_database).toBe("tickets_test");
  });

  beforeEach(async () => {
    await testPool.query("TRUNCATE TABLE bookings, events, users CASCADE");
  });

  afterAll(async () => {
    await testPool.end();
  });

  it("changes events.ticket_price to integer and bookings.total_price to bigint", async () => {
    const res = await testPool.query<{
      table_name: string;
      column_name: string;
      data_type: string;
    }>(
      `SELECT table_name, column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = 'public'
         AND (
           (table_name = 'events' AND column_name = 'ticket_price')
           OR (table_name = 'bookings' AND column_name = 'total_price')
         )
       ORDER BY table_name`,
    );

    expect(res.rows).toEqual([
      {
        table_name: "bookings",
        column_name: "total_price",
        data_type: "bigint",
      },
      {
        table_name: "events",
        column_name: "ticket_price",
        data_type: "integer",
      },
    ]);
  });

  it("rejects fractional prices on events.ticket_price and bookings.total_price", async () => {
    const userRes = await testPool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ["User", `u-${randomUUID()}@example.com`, "hash"],
    );
    const userId = userRes.rows[0].id;

    let eventErr: unknown;
    try {
      await testPool.query(
        `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
          "Concert",
          "Arena",
          "concert",
          "2027-01-15T19:00:00Z",
          49.99,
          100,
        ],
      );
    } catch (error) {
      eventErr = error;
    }
    expect(eventErr).toBeInstanceOf(DatabaseError);
    expect((eventErr as DatabaseError).code).toBe("22P02");

    const validEventRes = await testPool.query<{ id: string }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
        "Concert",
        "Arena",
        "concert",
        "2027-01-15T19:00:00Z",
        500,
        100,
      ],
    );
    const eventId = validEventRes.rows[0].id;

    let bookingErr: unknown;
    try {
      await testPool.query(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, eventId, 2, 99.98, "confirmed"],
      );
    } catch (error) {
      bookingErr = error;
    }
    expect(bookingErr).toBeInstanceOf(DatabaseError);
    expect((bookingErr as DatabaseError).code).toBe("22P02");
  });

  it("supports large bigint total_price values and keeps check constraints with exact names", async () => {
    const userRes = await testPool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ["User", `u-${randomUUID()}@example.com`, "hash"],
    );
    const userId = userRes.rows[0].id;

    const eventRes = await testPool.query<{
      id: string;
      price_type: string;
    }>(
      `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, pg_typeof(ticket_price)::text AS price_type`,
      [
        `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
        "Big Event",
        "Stadium",
        "concert",
        "2027-01-15T19:00:00Z",
        1000000,
        100,
      ],
    );
    expect(eventRes.rows[0].price_type).toBe("integer");

    const bookingRes = await testPool.query<{
      total_price: string;
      total_type: string;
    }>(
      `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING total_price, pg_typeof(total_price)::text AS total_type`,
      [userId, eventRes.rows[0].id, 5000, 5000000000, "confirmed"],
    );
    expect(bookingRes.rows[0].total_type).toBe("bigint");
    expect(Number(bookingRes.rows[0].total_price)).toBe(5000000000);

    let negEventErr: unknown;
    try {
      await testPool.query(
        `INSERT INTO events (event_code, name, venue, category, starts_at, ticket_price, seats_available)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          `EVT-${randomUUID().slice(0, 8).toUpperCase()}`,
          "Neg Event",
          "Arena",
          "concert",
          "2027-01-15T19:00:00Z",
          -1,
          10,
        ],
      );
    } catch (error) {
      negEventErr = error;
    }
    expect(negEventErr).toBeInstanceOf(DatabaseError);
    expect((negEventErr as DatabaseError).code).toBe("23514");
    expect((negEventErr as DatabaseError).constraint).toBe(
      "events_ticket_price_check",
    );

    let negBookingErr: unknown;
    try {
      await testPool.query(
        `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, eventRes.rows[0].id, 1, -1, "confirmed"],
      );
    } catch (error) {
      negBookingErr = error;
    }
    expect(negBookingErr).toBeInstanceOf(DatabaseError);
    expect((negBookingErr as DatabaseError).code).toBe("23514");
    expect((negBookingErr as DatabaseError).constraint).toBe(
      "bookings_total_price_check",
    );
  });
});
