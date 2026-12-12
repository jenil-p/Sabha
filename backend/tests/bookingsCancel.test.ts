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

const TEST_JWT_SECRET = "test-jwt-secret-for-bookings-cancel";

async function insertUser(role: "user" | "admin" = "user"): Promise<{
  id: string;
  token: string;
}> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    ["User", `cancel-${randomUUID()}@example.com`, "hash", role],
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
     VALUES ($1, $2, $3, 'concert', $4, 500, $5, $6)
     RETURNING id`,
    [
      options.eventCode,
      "Cancel Event",
      "Main Hall",
      options.startsAt,
      options.seatsAvailable ?? 20,
      options.deletedAt ?? null,
    ],
  );
  return res.rows[0].id;
}

async function insertBooking(options: {
  userId: string;
  eventId: string;
  tickets: number;
  status?: "confirmed" | "cancelled";
  cancelledAt?: string | null;
}): Promise<string> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO bookings (user_id, event_id, tickets, total_price, status, cancelled_at)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      options.userId,
      options.eventId,
      options.tickets,
      options.tickets * 500,
      options.status ?? "confirmed",
      options.cancelledAt ?? null,
    ],
  );
  return res.rows[0].id;
}

describe("POST /api/bookings/:id/cancel", () => {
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
    const owner = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "CAN-AUTH-1",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const bookingId = await insertBooking({
      userId: owner.id,
      eventId,
      tickets: 2,
    });
    const app = createApp();

    const response = await request(app).post(`/api/bookings/${bookingId}/cancel`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 403 when another user or an admin attempts to cancel someone else's booking, leaving booking and seats unchanged", async () => {
    const owner = await insertUser("user");
    const otherUser = await insertUser("user");
    const admin = await insertUser("admin");
    const eventId = await insertEvent({
      eventCode: "CAN-OWN-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const bookingId = await insertBooking({
      userId: owner.id,
      eventId,
      tickets: 4,
    });
    const app = createApp();

    for (const token of [otherUser.token, admin.token]) {
      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(403);
      expect(response.body).toEqual({
        error: {
          code: "FORBIDDEN",
          message: expect.any(String),
          details: null,
        },
      });
    }

    const bookingDb = await testPool.query<{
      status: string;
      cancelled_at: Date | null;
    }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [bookingId]);
    expect(bookingDb.rows[0].status).toBe("confirmed");
    expect(bookingDb.rows[0].cancelled_at).toBeNull();

    const eventDb = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [eventId],
    );
    expect(eventDb.rows[0].seats_available).toBe(10);
  });

  it("returns 404 for malformed or unknown booking id", async () => {
    const caller = await insertUser("user");
    const app = createApp();

    for (const targetId of ["not-a-uuid", randomUUID()]) {
      const response = await request(app)
        .post(`/api/bookings/${targetId}/cancel`)
        .set("Authorization", `Bearer ${caller.token}`);

      expect(response.status).toBe(404);
      expect(response.body).toEqual({
        error: {
          code: "BOOKING_NOT_FOUND",
          message: expect.any(String),
          details: null,
        },
      });
    }
  });

  it("returns distinct 409 codes for already-cancelled booking vs event already started, leaving booking and seats unchanged", async () => {
    const owner = await insertUser("user");
    const futureEventId = await insertEvent({
      eventCode: "CAN-DUP-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 15,
    });
    const pastEventId = await insertEvent({
      eventCode: "CAN-PAST-1",
      startsAt: "2020-01-01T18:00:00Z",
      seatsAvailable: 8,
    });

    const cancelledTime = "2026-06-01T10:00:00Z";
    const alreadyCancelledId = await insertBooking({
      userId: owner.id,
      eventId: futureEventId,
      tickets: 3,
      status: "cancelled",
      cancelledAt: cancelledTime,
    });
    const pastEventBookingId = await insertBooking({
      userId: owner.id,
      eventId: pastEventId,
      tickets: 2,
      status: "confirmed",
    });

    const app = createApp();

    const dupRes = await request(app)
      .post(`/api/bookings/${alreadyCancelledId}/cancel`)
      .set("Authorization", `Bearer ${owner.token}`);
    expect(dupRes.status).toBe(409);
    expect(dupRes.body).toEqual({
      error: {
        code: "BOOKING_ALREADY_CANCELLED",
        message: expect.any(String),
        details: null,
      },
    });

    const pastRes = await request(app)
      .post(`/api/bookings/${pastEventBookingId}/cancel`)
      .set("Authorization", `Bearer ${owner.token}`);
    expect(pastRes.status).toBe(409);
    expect(pastRes.body).toEqual({
      error: {
        code: "EVENT_IN_PAST",
        message: expect.any(String),
        details: null,
      },
    });

    expect(dupRes.body.error.code).not.toBe(pastRes.body.error.code);

    const futureSeats = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [futureEventId],
    );
    const pastSeats = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [pastEventId],
    );
    expect(futureSeats.rows[0].seats_available).toBe(15);
    expect(pastSeats.rows[0].seats_available).toBe(8);

    const pastBooking = await testPool.query<{
      status: string;
      cancelled_at: Date | null;
    }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [
      pastEventBookingId,
    ]);
    expect(pastBooking.rows[0].status).toBe("confirmed");
    expect(pastBooking.rows[0].cancelled_at).toBeNull();
  });

  it("cancels a confirmed booking, sets cancelledAt, and returns seats so they can be booked again", async () => {
    const owner = await insertUser("user");
    const otherUser = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "CAN-REBOOK-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 3,
    });
    const app = createApp();

    const bookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ tickets: 3 });
    expect(bookRes.status).toBe(201);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookRes.body.booking.id}/cancel`)
      .set("Authorization", `Bearer ${owner.token}`);

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body).toEqual({
      booking: {
        id: bookRes.body.booking.id,
        userId: owner.id,
        eventId,
        tickets: 3,
        totalPrice: 1500,
        status: "cancelled",
        bookedAt: expect.any(String),
        cancelledAt: expect.any(String),
      },
    });

    const rebookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${otherUser.token}`)
      .send({ tickets: 3 });
    expect(rebookRes.status).toBe(201);
  });

  it("rolls back booking status change if returning seats to event fails", async () => {
    const owner = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "CAN-ROLLBACK-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const bookingId = await insertBooking({
      userId: owner.id,
      eventId,
      tickets: 4,
      status: "confirmed",
    });

    await testPool.query(`
      CREATE OR REPLACE FUNCTION fail_event_seat_return_for_test()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'forced event update failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await testPool.query(`
      CREATE TRIGGER trg_fail_event_seat_return_for_test
      BEFORE UPDATE ON events
      FOR EACH ROW
      EXECUTE FUNCTION fail_event_seat_return_for_test();
    `);

    try {
      const app = createApp();
      const response = await request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${owner.token}`);

      expect(response.status).toBe(500);

      const bookingDb = await testPool.query<{
        status: string;
        cancelled_at: Date | null;
      }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [
        bookingId,
      ]);
      expect(bookingDb.rows[0].status).toBe("confirmed");
      expect(bookingDb.rows[0].cancelled_at).toBeNull();

      const eventDb = await testPool.query<{ seats_available: number }>(
        "SELECT seats_available FROM events WHERE id = $1",
        [eventId],
      );
      expect(eventDb.rows[0].seats_available).toBe(10);
    } finally {
      await testPool.query(
        "DROP TRIGGER IF EXISTS trg_fail_event_seat_return_for_test ON events",
      );
      await testPool.query(
        "DROP FUNCTION IF EXISTS fail_event_seat_return_for_test()",
      );
    }
  });

  it("handles 10 concurrent cancels of one booking: 1 returns 200, 9 return 409, seats returned once", async () => {
    const owner = await insertUser("user");
    const eventId = await insertEvent({
      eventCode: "CAN-RACE-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const bookingId = await insertBooking({
      userId: owner.id,
      eventId,
      tickets: 5,
      status: "confirmed",
    });
    const app = createApp();

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set("Authorization", `Bearer ${owner.token}`),
      ),
    );

    for (const response of responses) {
      expect(response.status).not.toBe(500);
    }

    const successes = responses.filter((r) => r.status === 200);
    const conflicts = responses.filter((r) => r.status === 409);
    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    const eventDb = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [eventId],
    );
    expect(eventDb.rows[0].seats_available).toBe(15);
  });

  it("races cancel against DELETE /api/events/:id 20 times without deadlocks, 500s, or double seat returns", async () => {
    const owner = await insertUser("user");
    const admin = await insertUser("admin");
    const app = createApp();

    for (let i = 1; i <= 20; i++) {
      const eventId = await insertEvent({
        eventCode: `RACE-DEL-${i}`,
        startsAt: "2027-08-01T18:00:00Z",
        seatsAvailable: 10,
      });
      const targetBookingId = await insertBooking({
        userId: owner.id,
        eventId,
        tickets: 3,
        status: "confirmed",
      });
      const siblingBookingId = await insertBooking({
        userId: owner.id,
        eventId,
        tickets: 4,
        status: "confirmed",
      });

      const [cancelRes, deleteRes] = await Promise.all([
        request(app)
          .post(`/api/bookings/${targetBookingId}/cancel`)
          .set("Authorization", `Bearer ${owner.token}`),
        request(app)
          .delete(`/api/events/${eventId}`)
          .set("Authorization", `Bearer ${admin.token}`),
      ]);

      expect(cancelRes.status).not.toBe(500);
      expect(deleteRes.status).toBe(204);
      expect([200, 409]).toContain(cancelRes.status);

      const eventDb = await testPool.query<{
        deleted_at: Date | null;
        seats_available: number;
      }>("SELECT deleted_at, seats_available FROM events WHERE id = $1", [
        eventId,
      ]);
      expect(eventDb.rows[0].deleted_at).toBeInstanceOf(Date);
      expect(eventDb.rows[0].seats_available).toBe(17);

      const bookingsDb = await testPool.query<{ status: string }>(
        "SELECT status FROM bookings WHERE id = ANY($1::uuid[])",
        [[targetBookingId, siblingBookingId]],
      );
      expect(bookingsDb.rows.every((row) => row.status === "cancelled")).toBe(
        true,
      );
    }
  });
});
