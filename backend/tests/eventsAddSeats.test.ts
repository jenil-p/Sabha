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

const TEST_JWT_SECRET = "test-jwt-secret-for-events-add-seats";

function makeToken(role: "user" | "admin"): string {
  return jwt.sign({ sub: randomUUID(), role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

async function insertEventRow(options: {
  eventCode: string;
  startsAt: string;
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
      "Seat Event",
      "Main Arena",
      "concert",
      options.startsAt,
      1000,
      options.seatsAvailable ?? 10,
      options.deletedAt ?? null,
      options.updatedAt ?? null,
    ],
  );
  return { id: res.rows[0].id, updatedAt: res.rows[0].updated_at };
}

describe("POST /api/events/:id/add-seats", () => {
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
      eventCode: "SEAT-AUTH-1",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();

    const response = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .send({ seats: 10 });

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
      eventCode: "SEAT-AUTH-2",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ seats: 10 });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("adds seats to a sold-out event, advances updatedAt, and returns 200", async () => {
    const { id, updatedAt: initialUpdatedAt } = await insertEventRow({
      eventCode: "SOLDOUT-ADD",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 0,
      updatedAt: "2026-01-01T00:00:00Z",
    });
    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 25 });

    expect(response.status).toBe(200);
    expect(response.body.event.id).toBe(id);
    expect(response.body.event.seatsAvailable).toBe(25);
    expect(
      new Date(response.body.event.updatedAt).getTime(),
    ).toBeGreaterThan(initialUpdatedAt.getTime());
  });

  it("increases seatsAvailable by exactly 100 across 20 concurrent requests adding 5 seats each", async () => {
    const { id } = await insertEventRow({
      eventCode: "CONC-SEATS",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 10,
    });
    const app = createApp();
    const adminToken = makeToken("admin");

    const responses = await Promise.all(
      Array.from({ length: 20 }, () =>
        request(app)
          .post(`/api/events/${id}/add-seats`)
          .set("Authorization", `Bearer ${adminToken}`)
          .send({ seats: 5 }),
      ),
    );

    for (const response of responses) {
      expect(response.status).toBe(200);
    }

    const dbRes = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [id],
    );
    expect(dbRes.rows[0].seats_available).toBe(110);
  });

  it("returns 400 and leaves seats_available unchanged for invalid seats values", async () => {
    const { id } = await insertEventRow({
      eventCode: "BAD-SEATS",
      startsAt: "2027-08-01T18:00:00Z",
      seatsAvailable: 15,
    });
    const app = createApp();
    const adminToken = makeToken("admin");

    const missingBodyRes = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(missingBodyRes.status).toBe(400);

    const invalidPayloads: Array<Record<string, unknown>> = [
      {},
      { seats: 0 },
      { seats: -5 },
      { seats: 2.5 },
      { seats: "10" },
      { seats: 100001 },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post(`/api/events/${id}/add-seats`)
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

    const dbRes = await testPool.query<{ seats_available: number }>(
      "SELECT seats_available FROM events WHERE id = $1",
      [id],
    );
    expect(dbRes.rows[0].seats_available).toBe(15);
  });

  it("returns 404 for malformed, unknown, or soft-deleted event ids", async () => {
    const { id: deletedId } = await insertEventRow({
      eventCode: "DEL-SEATS",
      startsAt: "2027-08-01T18:00:00Z",
      deletedAt: "2026-01-01T00:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    for (const targetId of ["not-a-uuid", randomUUID(), deletedId]) {
      const response = await request(app)
        .post(`/api/events/${targetId}/add-seats`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ seats: 5 });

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

  it("returns 409 when attempting to add seats to a past event", async () => {
    const { id } = await insertEventRow({
      eventCode: "PAST-SEATS",
      startsAt: "2020-01-01T18:00:00Z",
    });

    const app = createApp();
    const adminToken = makeToken("admin");

    const response = await request(app)
      .post(`/api/events/${id}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 10 });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: "EVENT_IN_PAST",
        message: expect.any(String),
        details: null,
      },
    });
  });
});
