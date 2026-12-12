import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { Pool } from "pg";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { createApp } from "../src/app.js";
import { pool as appPool } from "../src/db/pool.js";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/tickets_test";

const testPool = new Pool({
  connectionString: TEST_DATABASE_URL,
});

const TEST_JWT_SECRET = "test-jwt-secret-for-bookings-book";

async function insertUser(role: "user" | "admin" = "user"): Promise<{
  id: string;
  token: string;
}> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    ["Booker", `booker-${randomUUID()}@example.com`, "hash", role],
  );
  const id = res.rows[0].id;
  const token = jwt.sign({ sub: id, role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
  return { id, token };
}

async function insertEvent(options: {
  eventCode: string;
  startsAt: string;
  ticketPrice?: number;
  seatsAvailable?: number;
  deletedAt?: string | null;
}): Promise<string> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO events (
       event_code,
       name,
       venue,
       category,
       starts_at,
       ticket_price,
       seats_available,
       deleted_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      options.eventCode,
      "Booking Test Event",
      "Main Arena",
      "concert",
      options.startsAt,
      options.ticketPrice ?? 500,
      options.seatsAvailable ?? 20,
      options.deletedAt ?? null,
    ],
  );
  return res.rows[0].id;
}

describe("POST /api/events/:id/book", () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeAll(async () => {
    const dbCheck = await testPool.query<{ current_database: string }>(
      "SELECT current_database() AS current_database",
    );
    expect(dbCheck.rows[0]?.current_database).toBe("tickets_test");
  });

  beforeEach(async () => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
    await testPool.query("TRUNCATE TABLE bookings, events, users CASCADE");
  });

  afterEach(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  afterAll(async () => {
    await testPool.end();
    await appPool.end();
  });

  it("returns 401 when unauthenticated", async () => {
    const eventId = await insertEvent({
      eventCode: "BK-AUTH-1",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .send({ tickets: 1 });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("books tickets for an upcoming event, decrements seats, computes bigint totalPrice in SQL, and returns 201", async () => {
    const { id: userId, token } = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "BK-OK-1",
      startsAt: "2027-08-01T18:00:00Z",
      ticketPrice: 1000000,
      seatsAvailable: 5000,
    });
    const app = createApp();

    const response = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 3000 });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      booking: {
        id: expect.any(String),
        userId,
        eventId,
        tickets: 3000,
        totalPrice: 3000000000,
        status: "confirmed",
        bookedAt: expect.any(String),
        cancelledAt: null,
      },
    });
    expect(typeof response.body.booking.totalPrice).toBe("number");
    expect(typeof response.body.booking.tickets).toBe("number");

    const eventRes = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [eventId],
    );
    expect(eventRes.rows[0].seats_available).toBe(2000);
  });

  it("returns 400 for invalid tickets values and leaves seats and bookings unchanged", async () => {
    const { token } = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "BK-BAD-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const app = createApp();

    const missingBodyRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`);
    expect(missingBodyRes.status).toBe(400);

    const nonJsonRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .set("Content-Type", "text/plain")
      .send('{"tickets":1}');
    expect(nonJsonRes.status).toBe(400);

    const invalidPayloads: Array<Record<string, unknown>> = [
      {},
      { tickets: 0 },
      { tickets: -2 },
      { tickets: 1.5 },
      { tickets: "2" },
      { tickets: 2147483648 },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${token}`)
        .send(payload);
      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        error: {
          code: "VALIDATION_ERROR",
          message: expect.any(String),
          details: expect.any(Array),
        },
      });
    }

    const eventRes = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [eventId],
    );
    expect(eventRes.rows[0].seats_available).toBe(10);

    const bookingsRes = await testPool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM bookings WHERE event_id = $1",
      [eventId],
    );
    expect(bookingsRes.rows[0].count).toBe(0);
  });

  it("returns 404 for malformed, unknown, or soft-deleted event ids", async () => {
    const { token } = await insertUser("user");
    const deletedEventId = await insertEvent({
      eventCode: "BK-DEL-1",
      startsAt: "2027-08-01T18:00:00Z",
      deletedAt: "2026-01-01T00:00:00Z",
    });
    const app = createApp();

    for (const targetId of ["not-a-uuid", randomUUID(), deletedEventId]) {
      const response = await request(app)
        .post(`/api/events/${targetId}/book`)
        .set("Authorization", `Bearer ${token}`)
        .send({ tickets: 1 });

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: "EVENT_NOT_FOUND",
          message: expect.any(String),
          details: null,
        },
      });
    }
  });

  it("returns distinct 409 codes for past event vs insufficient seats and leaves seats and bookings unchanged", async () => {
    const { token } = await insertUser("user");
    const pastEventId = await insertEvent({
      eventCode: "BK-PAST-1",
      startsAt: "2020-01-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const lowSeatsEventId = await insertEvent({
      eventCode: "BK-LOW-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 2,
    });
    const app = createApp();

    const pastRes = await request(app)
      .post(`/api/events/${pastEventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 1 });
    expect(pastRes.status).toBe(409);
    expect(pastRes.body).toEqual({
      error: {
        code: "EVENT_IN_PAST",
        message: expect.any(String),
        details: null,
      },
    });

    const lowRes = await request(app)
      .post(`/api/events/${lowSeatsEventId}/book`)
      .set("Authorization", `Bearer ${token}`)
      .send({ tickets: 3 });
    expect(lowRes.status).toBe(409);
    expect(lowRes.body).toEqual({
      error: {
        code: "INSUFFICIENT_SEATS",
        message: expect.any(String),
        details: null,
      },
    });

    expect(pastRes.body.error.code).not.toBe(lowRes.body.error.code);

    const pastEventDb = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [pastEventId],
    );
    const lowEventDb = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [lowSeatsEventId],
    );
    expect(pastEventDb.rows[0].seats_available).toBe(10);
    expect(lowEventDb.rows[0].seats_available).toBe(2);

    const bookingsCount = await testPool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM bookings",
    );
    expect(bookingsCount.rows[0].count).toBe(0);
  });

  it("handles 20 concurrent requests for 1 ticket with 5 seats: 5 succeed (201), 15 return 409 INSUFFICIENT_SEATS, none 500", async () => {
    const users = await Promise.all(
      Array.from({ length: 20 }, () => insertUser("user")),
    );
    const eventId = await insertEvent({
      eventCode: "BK-RACE-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 5,
    });
    const app = createApp();

    const responses = await Promise.all(
      users.map(({ token }) =>
        request(app)
          .post(`/api/events/${eventId}/book`)
          .set("Authorization", `Bearer ${token}`)
          .send({ tickets: 1 }),
      ),
    );

    for (const response of responses) {
      expect(response.status).not.toBe(500);
    }

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(successes).toHaveLength(5);
    expect(conflicts).toHaveLength(15);

    for (const conflict of conflicts) {
      expect(conflict.body).toEqual({
        error: {
          code: "INSUFFICIENT_SEATS",
          message: expect.any(String),
          details: null,
        },
      });
    }

    const eventRes = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [eventId],
    );
    expect(eventRes.rows[0].seats_available).toBe(0);

    const bookingsRes = await testPool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM bookings WHERE event_id = $1",
      [eventId],
    );
    expect(bookingsRes.rows[0].count).toBe(5);
  });

  it("rolls back the seat decrement if inserting the booking fails", async () => {
    const { token } = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "BK-ROLLBACK-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });

    await testPool.query(`
      CREATE OR REPLACE FUNCTION fail_booking_insert_for_test()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'forced booking insert failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await testPool.query(`
      CREATE TRIGGER trg_fail_booking_insert_for_test
      BEFORE INSERT ON bookings
      FOR EACH ROW
      EXECUTE FUNCTION fail_booking_insert_for_test();
    `);

    try {
      const app = createApp();
      const response = await request(app)
        .post(`/api/events/${eventId}/book`)
        .set("Authorization", `Bearer ${token}`)
        .send({ tickets: 3 });

      expect(response.status).toBe(500);

      const eventRes = await testPool.query<{ seats_available: number }>(
        "SELECT seats_available FROM events WHERE id = $1",
        [eventId],
      );
      expect(eventRes.rows[0].seats_available).toBe(10);

      const bookingsRes = await testPool.query<{ count: number }>(
        "SELECT COUNT(*)::int AS count FROM bookings WHERE event_id = $1",
        [eventId],
      );
      expect(bookingsRes.rows[0].count).toBe(0);
    } finally {
      await testPool.query(
        "DROP TRIGGER IF EXISTS trg_fail_booking_insert_for_test ON bookings",
      );
      await testPool.query(
        "DROP FUNCTION IF EXISTS fail_booking_insert_for_test()",
      );
    }
  });

  it("does not alter a booking's totalPrice when event ticketPrice is updated later", async () => {
    const { token: userToken } = await insertUser("user");
    const { token: adminToken } = await insertUser("admin");
    const eventId = await insertEvent({
      eventCode: "BK-PRICE-LOCK",
      startsAt: "2027-08-01T18:00:00Z",
      ticketPrice: 500,
      seatsAvailable: 10,
    });
    const app = createApp();

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 3 });
    expect(bookRes.status).toBe(201);
    expect(bookRes.body.booking.totalPrice).toBe(1500);

    const updateRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        eventCode: "BK-PRICE-LOCK",
        name: "Booking Test Event",
        venue: "Main Arena",
        category: "concert",
        startsAt: "2027-08-01T18:00:00Z",
        ticketPrice: 2000,
      });
    expect(updateRes.status).toBe(200);

    const bookingDb = await testPool.query<{ total_price: string }>(
      "SELECT total_price FROM bookings WHERE id = $1",
      [bookRes.body.booking.id],
    );
    expect(Number(bookingDb.rows[0].total_price)).toBe(1500);
  });
});
