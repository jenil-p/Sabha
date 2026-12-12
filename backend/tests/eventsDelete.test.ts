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

const TEST_JWT_SECRET = "test-jwt-secret-for-events-delete";

function makeToken(role: "user" | "admin"): string {
  return jwt.sign({ sub: randomUUID(), role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

async function insertUserRow(): Promise<string> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id`,
    ["Test User", `user-${randomUUID()}@example.com`, "hash"],
  );
  return res.rows[0].id;
}

async function insertEventRow(options: {
  eventCode: string;
  name?: string;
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
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id`,
    [
      options.eventCode,
      options.name ?? "Delete Test Event",
      "Main Arena",
      "concert",
      options.startsAt,
      1000,
      options.seatsAvailable ?? 20,
      options.deletedAt ?? null,
    ],
  );
  return res.rows[0].id;
}

async function insertBookingRow(options: {
  userId: string;
  eventId: string;
  tickets: number;
  status: "confirmed" | "cancelled";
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
      options.tickets * 1000,
      options.status,
      options.cancelledAt ?? null,
    ],
  );
  return res.rows[0].id;
}

describe("DELETE /api/events/:id", () => {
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
    const id = await insertEventRow({
      eventCode: "DEL-AUTH-1",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();

    const response = await request(app).delete(`/api/events/${id}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 403 when authenticated as a normal user", async () => {
    const id = await insertEventRow({
      eventCode: "DEL-AUTH-2",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .delete(`/api/events/${id}`)
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("soft deletes an upcoming event, cancels confirmed bookings, ignores already-cancelled and other-event bookings, and returns tickets", async () => {
    const userId = await insertUserRow();
    const eventId = await insertEventRow({
      eventCode: "DEL-UP-1",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const otherEventId = await insertEventRow({
      eventCode: "DEL-OTHER",
      startsAt: "2027-08-02T18:00:00Z",
      seatsAvailable: 30,
    });

    const confirmedA = await insertBookingRow({
      userId,
      eventId,
      tickets: 3,
      status: "confirmed",
    });
    const confirmedB = await insertBookingRow({
      userId,
      eventId,
      tickets: 4,
      status: "confirmed",
    });
    const priorCancelTime = "2026-05-01T12:00:00Z";
    const alreadyCancelled = await insertBookingRow({
      userId,
      eventId,
      tickets: 5,
      status: "cancelled",
      cancelledAt: priorCancelTime,
    });
    const otherBooking = await insertBookingRow({
      userId,
      eventId: otherEventId,
      tickets: 2,
      status: "confirmed",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .delete(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");

    const eventRes = await testPool.query<{
      deleted_at: Date | null;
      seats_available: number;
    }>("SELECT deleted_at, seats_available FROM events WHERE id = $1", [
      eventId,
    ]);
    expect(eventRes.rows[0].deleted_at).toBeInstanceOf(Date);
    expect(eventRes.rows[0].seats_available).toBe(17);

    const bookingsRes = await testPool.query<{
      id: string;
      status: string;
      cancelled_at: Date | null;
    }>(
      "SELECT id, status, cancelled_at FROM bookings WHERE id = ANY($1::uuid[])",
      [[confirmedA, confirmedB, alreadyCancelled, otherBooking]],
    );
    const byId = new Map(bookingsRes.rows.map((row) => [row.id, row]));

    expect(byId.get(confirmedA)?.status).toBe("cancelled");
    expect(byId.get(confirmedA)?.cancelled_at).toBeInstanceOf(Date);
    expect(byId.get(confirmedB)?.status).toBe("cancelled");
    expect(byId.get(confirmedB)?.cancelled_at).toBeInstanceOf(Date);

    expect(byId.get(alreadyCancelled)?.status).toBe("cancelled");
    expect(byId.get(alreadyCancelled)?.cancelled_at?.toISOString()).toBe(
      "2026-05-01T12:00:00.000Z",
    );

    expect(byId.get(otherBooking)?.status).toBe("confirmed");
    expect(byId.get(otherBooking)?.cancelled_at).toBeNull();
  });

  it("soft deletes a past event with 204 while keeping its bookings and seats_available unchanged", async () => {
    const userId = await insertUserRow();
    const pastEventId = await insertEventRow({
      eventCode: "DEL-PAST-1",
      startsAt: "2020-01-01T18:00:00Z",
      seatsAvailable: 8,
    });
    const bookingId = await insertBookingRow({
      userId,
      eventId: pastEventId,
      tickets: 2,
      status: "confirmed",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .delete(`/api/events/${pastEventId}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(204);

    const eventRes = await testPool.query<{
      deleted_at: Date | null;
      seats_available: number;
    }>("SELECT deleted_at, seats_available FROM events WHERE id = $1", [
      pastEventId,
    ]);
    expect(eventRes.rows[0].deleted_at).toBeInstanceOf(Date);
    expect(eventRes.rows[0].seats_available).toBe(8);

    const bookingRes = await testPool.query<{
      status: string;
      cancelled_at: Date | null;
    }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [bookingId]);
    expect(bookingRes.rows[0].status).toBe("confirmed");
    expect(bookingRes.rows[0].cancelled_at).toBeNull();
  });

  it("hides deleted event from list/search, returns 404 on PUT and add-seats, and keeps eventCode reserved", async () => {
    const eventId = await insertEventRow({
      eventCode: "RESERVED-CODE",
      name: "Unique Concert Name",
      startsAt: "2027-09-01T18:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const delRes = await request(app)
      .delete(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(204);

    const listRes = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.events).toHaveLength(0);

    const searchRes = await request(app)
      .get("/api/events/search?name=Unique")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.events).toHaveLength(0);

    const putRes = await request(app)
      .put(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        eventCode: "RESERVED-CODE",
        name: "Updated",
        venue: "Venue",
        category: "concert",
        startsAt: "2027-10-01T18:00:00Z",
        ticketPrice: 500,
      });
    expect(putRes.status).toBe(404);

    const seatsRes = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 5 });
    expect(seatsRes.status).toBe(404);

    const createSameCodeRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        eventCode: "reserved-code",
        name: "Another Concert",
        venue: "Arena",
        category: "concert",
        startsAt: "2027-10-01T18:00:00Z",
        ticketPrice: 500,
        seatsAvailable: 20,
      });
    expect(createSameCodeRes.status).toBe(409);
  });

  it("returns 404 for malformed, unknown, or already-deleted event ids", async () => {
    const deletedId = await insertEventRow({
      eventCode: "ALREADY-DEL",
      startsAt: "2027-08-01T18:00:00Z",
      deletedAt: "2026-01-01T00:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    for (const targetId of ["not-a-uuid", randomUUID(), deletedId]) {
      const response = await request(app)
        .delete(`/api/events/${targetId}`)
        .set("Authorization", `Bearer ${adminToken}`);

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

  it("produces one 204 and one 404 for two concurrent deletes, returning tickets only once", async () => {
    const userId = await insertUserRow();
    const eventId = await insertEventRow({
      eventCode: "CONC-DEL",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    await insertBookingRow({
      userId,
      eventId,
      tickets: 6,
      status: "confirmed",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const [resA, resB] = await Promise.all([
      request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`),
      request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([204, 404]);

    const eventRes = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [eventId],
    );
    expect(eventRes.rows[0].seats_available).toBe(16);
  });

  it("rolls back the entire delete if cancelling bookings fails", async () => {
    const userId = await insertUserRow();
    const eventId = await insertEventRow({
      eventCode: "ROLLBACK-DEL",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 12,
    });
    const bookingId = await insertBookingRow({
      userId,
      eventId,
      tickets: 3,
      status: "confirmed",
    });

    await testPool.query(`
      CREATE OR REPLACE FUNCTION fail_booking_update_for_test()
      RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'forced booking update failure';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await testPool.query(`
      CREATE TRIGGER trg_fail_booking_update_for_test
      BEFORE UPDATE ON bookings
      FOR EACH ROW
      EXECUTE FUNCTION fail_booking_update_for_test();
    `);

    try {
      const app = createApp();
      const adminToken = makeToken("admin");

      const response = await request(app)
        .delete(`/api/events/${eventId}`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(response.status).toBe(500);

      const eventRes = await testPool.query<{
        deleted_at: Date | null;
        seats_available: number;
      }>("SELECT deleted_at, seats_available FROM events WHERE id = $1", [
        eventId,
      ]);
      expect(eventRes.rows[0].deleted_at).toBeNull();
      expect(eventRes.rows[0].seats_available).toBe(12);

      const bookingRes = await testPool.query<{
        status: string;
        cancelled_at: Date | null;
      }>("SELECT status, cancelled_at FROM bookings WHERE id = $1", [
        bookingId,
      ]);
      expect(bookingRes.rows[0].status).toBe("confirmed");
      expect(bookingRes.rows[0].cancelled_at).toBeNull();
    } finally {
      await testPool.query(
        "DROP TRIGGER IF EXISTS trg_fail_booking_update_for_test ON bookings",
      );
      await testPool.query(
        "DROP FUNCTION IF EXISTS fail_booking_update_for_test()",
      );
    }
  });
});
