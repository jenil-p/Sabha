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

const TEST_JWT_SECRET = "test-jwt-secret-for-events-create";

function makeToken(role: "user" | "admin"): string {
  return jwt.sign({ sub: randomUUID(), role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

function validEventPayload(overrides?: Record<string, unknown>) {
  return {
    eventCode: "ROCK-2027",
    name: "Summer Rock Night",
    venue: "National Stadium",
    category: "concert",
    startsAt: "2027-06-15T19:00:00+05:30",
    ticketPrice: 1500,
    seatsAvailable: 250,
    ...overrides,
  };
}

describe("POST /api/events", () => {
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
    const app = createApp();

    const response = await request(app)
      .post("/api/events")
      .send(validEventPayload());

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
    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${userToken}`)
      .send(validEventPayload());

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("creates an event, normalizes fields, returns 201 camelCase DTO, and ignores id/createdAt/deletedAt", async () => {
    const app = createApp();
    const adminToken = makeToken("admin");
    const ignoredId = "00000000-0000-0000-0000-000000000001";

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(
        validEventPayload({
          id: ignoredId,
          createdAt: "2000-01-01T00:00:00Z",
          deletedAt: "2020-01-01T00:00:00Z",
          eventCode: "  rock-2027  ",
          name: "  Summer Rock Night  ",
          venue: "  National Stadium  ",
        }),
      );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      event: {
        id: expect.any(String),
        eventCode: "ROCK-2027",
        name: "Summer Rock Night",
        venue: "National Stadium",
        category: "concert",
        startsAt: expect.any(String),
        ticketPrice: 1500,
        seatsAvailable: 250,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    });
    expect(response.body.event.id).not.toBe(ignoredId);
    expect(response.body.event.createdAt).not.toBe("2000-01-01T00:00:00Z");
    expect(response.body.event).not.toHaveProperty("deletedAt");
    expect(typeof response.body.event.ticketPrice).toBe("number");
    expect(typeof response.body.event.seatsAvailable).toBe("number");

    const dbRes = await testPool.query<{ deleted_at: Date | null }>(
      "SELECT deleted_at FROM events WHERE id = $1",
      [response.body.event.id],
    );
    expect(dbRes.rows).toHaveLength(1);
    expect(dbRes.rows[0].deleted_at).toBeNull();
  });

  it("accepts boundary values and all valid categories", async () => {
    const app = createApp();
    const adminToken = makeToken("admin");

    const minRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(
        validEventPayload({
          eventCode: "A1B",
          category: "sports",
          ticketPrice: 0,
          seatsAvailable: 0,
        }),
      );
    expect(minRes.status).toBe(201);
    expect(minRes.body.event.ticketPrice).toBe(0);
    expect(minRes.body.event.seatsAvailable).toBe(0);

    const maxRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(
        validEventPayload({
          eventCode: "B".repeat(32),
          category: "theatre",
          ticketPrice: 1000000,
          seatsAvailable: 100000,
        }),
      );
    expect(maxRes.status).toBe(201);
    expect(maxRes.body.event.ticketPrice).toBe(1000000);
    expect(maxRes.body.event.seatsAvailable).toBe(100000);
  });

  it("returns 400 for invalid fields, string/decimal prices or seats, and invalid/past/no-offset/impossible startsAt", async () => {
    const app = createApp();
    const adminToken = makeToken("admin");

    const missingBodyRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(missingBodyRes.status).toBe(400);

    const nonJsonRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .set("Content-Type", "text/plain")
      .send(JSON.stringify(validEventPayload()));
    expect(nonJsonRes.status).toBe(400);

    const invalidPayloads: Array<Record<string, unknown>> = [
      validEventPayload({ eventCode: "AB" }),
      validEventPayload({ eventCode: "A".repeat(33) }),
      validEventPayload({ eventCode: "ROCK_01" }),
      validEventPayload({ eventCode: "ROCK 01" }),
      validEventPayload({ name: "   " }),
      validEventPayload({ name: "a".repeat(201) }),
      validEventPayload({ venue: "   " }),
      validEventPayload({ venue: "a".repeat(201) }),
      validEventPayload({ category: "music" }),
      validEventPayload({ ticketPrice: "500" }),
      validEventPayload({ ticketPrice: 500.5 }),
      validEventPayload({ ticketPrice: -1 }),
      validEventPayload({ ticketPrice: 1000001 }),
      validEventPayload({ seatsAvailable: "100" }),
      validEventPayload({ seatsAvailable: 10.5 }),
      validEventPayload({ seatsAvailable: -1 }),
      validEventPayload({ seatsAvailable: 100001 }),
      validEventPayload({ startsAt: "2027-06-15T19:00:00" }),
      validEventPayload({ startsAt: "2020-01-01T00:00:00Z" }),
      validEventPayload({ startsAt: "2027-02-30T10:00:00Z" }),
      validEventPayload({ startsAt: "not-a-date" }),
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post("/api/events")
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

  it('returns 409 when creating "rock-01" after "ROCK-01"', async () => {
    const app = createApp();
    const adminToken = makeToken("admin");

    const firstRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(validEventPayload({ eventCode: "ROCK-01" }));
    expect(firstRes.status).toBe(201);

    const secondRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(validEventPayload({ eventCode: "rock-01" }));
    expect(secondRes.status).toBe(409);
    expect(secondRes.body).toEqual({
      error: {
        code: "EVENT_CODE_ALREADY_EXISTS",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("produces exactly one 201 and one 409 for two concurrent creates with the same eventCode", async () => {
    const app = createApp();
    const adminToken = makeToken("admin");

    const [resA, resB] = await Promise.all([
      request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(validEventPayload({ eventCode: "RACE-01" })),
      request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(validEventPayload({ eventCode: "race-01" })),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const countRes = await testPool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM events WHERE event_code = $1",
      ["RACE-01"],
    );
    expect(countRes.rows[0]?.count).toBe(1);
  });
});
