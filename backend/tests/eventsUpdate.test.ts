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

const TEST_JWT_SECRET = "test-jwt-secret-for-events-update";

function makeToken(role: "user" | "admin"): string {
  return jwt.sign({ sub: randomUUID(), role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

function validUpdatePayload(overrides?: Record<string, unknown>) {
  return {
    eventCode: "UPD-2027",
    name: "Updated Concert",
    venue: "Updated Arena",
    category: "concert",
    startsAt: "2027-10-15T19:00:00+05:30",
    ticketPrice: 2000,
    ...overrides,
  };
}

async function insertEventRow(options: {
  eventCode: string;
  name?: string;
  venue?: string;
  category?: string;
  startsAt: string;
  ticketPrice?: number;
  seatsAvailable?: number;
  deletedAt?: string | null;
  updatedAt?: string;
}): Promise<{ id: string; updatedAt: Date }> {
  const res = await testPool.query<{ id: string; updated_at: Date }>(
    `INSERT INTO events (
       event_code,
       name,
       venue,
       category,
       starts_at,
       ticket_price,
       seats_available,
       deleted_at,
       updated_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9::timestamptz, now()))
     RETURNING id, updated_at`,
    [
      options.eventCode,
      options.name ?? "Original Event",
      options.venue ?? "Original Venue",
      options.category ?? "concert",
      options.startsAt,
      options.ticketPrice ?? 1000,
      options.seatsAvailable ?? 75,
      options.deletedAt ?? null,
      options.updatedAt ?? null,
    ],
  );
  return { id: res.rows[0].id, updatedAt: res.rows[0].updated_at };
}

describe("PUT /api/events/:id", () => {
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
    const { id } = await insertEventRow({
      eventCode: "AUTH-01",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();

    const response = await request(app)
      .put(`/api/events/${id}`)
      .send(validUpdatePayload());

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
    const { id } = await insertEventRow({
      eventCode: "AUTH-02",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set("Authorization", `Bearer ${userToken}`)
      .send(validUpdatePayload());

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("replaces all editable fields, keeps own eventCode, keeps seatsAvailable unchanged, and advances updatedAt", async () => {
    const { id, updatedAt: initialUpdatedAt } = await insertEventRow({
      eventCode: "OWN-01",
      name: "Old Name",
      venue: "Old Venue",
      category: "concert",
      startsAt: "2027-08-01T18:00:00Z",
      ticketPrice: 1000,
      seatsAvailable: 42,
      updatedAt: "2026-01-01T00:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send(
        validUpdatePayload({
          eventCode: "  own-01  ",
          name: "  New Conference  ",
          venue: "  Grand Center  ",
          category: "conference",
          startsAt: "2027-11-01T09:00:00+05:30",
          ticketPrice: 2500,
        }),
      );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      event: {
        id,
        eventCode: "OWN-01",
        name: "New Conference",
        venue: "Grand Center",
        category: "conference",
        startsAt: expect.any(String),
        ticketPrice: 2500,
        seatsAvailable: 42,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    expect(
      new Date(response.body.event.updatedAt).getTime(),
    ).toBeGreaterThan(initialUpdatedAt.getTime());
  });

  it("returns 409 when taking another event's code (including a soft-deleted event)", async () => {
    await insertEventRow({
      eventCode: "TAKEN-ACTIVE",
      startsAt: "2027-08-01T18:00:00Z",
    });
    await insertEventRow({
      eventCode: "TAKEN-DELETED",
      startsAt: "2027-08-01T18:00:00Z",
      deletedAt: "2026-01-01T00:00:00Z",
    });
    const { id } = await insertEventRow({
      eventCode: "TARGET-01",
      startsAt: "2027-08-02T18:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const activeConflict = await request(app)
      .put(`/api/events/${id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send(validUpdatePayload({ eventCode: "taken-active" }));
    expect(activeConflict.status).toBe(409);
    expect(activeConflict.body).toEqual({
      error: {
        code: "EVENT_CODE_ALREADY_EXISTS",
        message: expect.any(String),
        details: null,
      },
    });

    const deletedConflict = await request(app)
      .put(`/api/events/${id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send(validUpdatePayload({ eventCode: "taken-deleted" }));
    expect(deletedConflict.status).toBe(409);
    expect(deletedConflict.body).toEqual({
      error: {
        code: "EVENT_CODE_ALREADY_EXISTS",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 400 when seatsAvailable is in the body, a required field is missing, or validation fails", async () => {
    const { id } = await insertEventRow({
      eventCode: "VAL-01",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();
    const adminToken = makeToken("admin");

    const base = validUpdatePayload();
    const { name: _omitName, ...missingName } = base;

    const invalidPayloads: Array<Record<string, unknown>> = [
      validUpdatePayload({ seatsAvailable: 50 }),
      missingName,
      validUpdatePayload({ startsAt: "2020-01-01T00:00:00Z" }),
      validUpdatePayload({ startsAt: "2027-08-01T18:00:00" }),
      validUpdatePayload({ ticketPrice: "2000" }),
      validUpdatePayload({ ticketPrice: 99.5 }),
      validUpdatePayload({ category: "invalid" }),
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .put(`/api/events/${id}`)
        .set("Authorization", `Bearer ${adminToken}`)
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
  });

  it("returns 404 for malformed, unknown, or soft-deleted event ids", async () => {
    const { id: deletedId } = await insertEventRow({
      eventCode: "DEL-UPD",
      startsAt: "2027-08-01T18:00:00Z",
      deletedAt: "2026-01-01T00:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    for (const targetId of ["not-a-uuid", randomUUID(), deletedId]) {
      const response = await request(app)
        .put(`/api/events/${targetId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send(validUpdatePayload());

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

  it("returns 409 when attempting to update a past event", async () => {
    const { id } = await insertEventRow({
      eventCode: "PAST-UPD",
      startsAt: "2020-01-01T18:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .put(`/api/events/${id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send(validUpdatePayload());

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_IN_PAST",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("does not change total_price on existing bookings when ticketPrice changes", async () => {
    const userRes = await testPool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id`,
      ["Buyer", `buyer-${randomUUID()}@example.com`, "hash"],
    );
    const { id: eventId } = await insertEventRow({
      eventCode: "BOOK-PRICE",
      startsAt: "2027-08-01T18:00:00Z",
      ticketPrice: 1000,
    });
    const bookingRes = await testPool.query<{ id: string }>(
      `INSERT INTO bookings (user_id, event_id, tickets, total_price, status)
       VALUES ($1, $2, $3, $4, 'confirmed')
       RETURNING id`,
      [userRes.rows[0].id, eventId, 3, 3000],
    );
    const bookingId = bookingRes.rows[0].id;

    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .put(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send(validUpdatePayload({ ticketPrice: 2500 }));

    expect(response.status).toBe(200);

    const updatedBooking = await testPool.query<{ total_price: string }>(
      "SELECT total_price FROM bookings WHERE id = $1",
      [bookingId],
    );
    expect(Number(updatedBooking.rows[0].total_price)).toBe(3000);
  });
});
