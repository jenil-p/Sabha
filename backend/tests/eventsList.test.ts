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

const TEST_JWT_SECRET = "test-jwt-secret-for-events-list";

function makeToken(role: "user" | "admin"): string {
  return jwt.sign({ sub: randomUUID(), role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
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
      options.name ?? "Event Name",
      options.venue ?? "Main Venue",
      options.category ?? "concert",
      options.startsAt,
      options.ticketPrice ?? 500,
      options.seatsAvailable ?? 50,
      options.deletedAt ?? null,
    ],
  );
  return res.rows[0].id;
}

describe("GET /api/events", () => {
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

    const response = await request(app).get("/api/events");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns total 0 and totalPages 0 on an empty table (ignoring past and deleted events)", async () => {
    await insertEventRow({
      eventCode: "PAST-01",
      startsAt: "2020-01-01T10:00:00Z",
    });
    await insertEventRow({
      eventCode: "DEL-01",
      startsAt: "2028-01-01T10:00:00Z",
      deletedAt: "2025-01-01T10:00:00Z",
    });

    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      events: [],
      pagination: {
        page: 1,
        limit: 50,
        total: 0,
        totalPages: 0,
      },
    });
  });

  it("returns upcoming non-deleted events including sold-out, ordered by startsAt then id, with ticketPrice as number", async () => {
    await insertEventRow({
      eventCode: "PAST-02",
      startsAt: "2020-05-01T10:00:00Z",
    });
    await insertEventRow({
      eventCode: "DELETED-02",
      startsAt: "2027-05-01T10:00:00Z",
      deletedAt: "2025-05-01T10:00:00Z",
    });

    const soldOutId = await insertEventRow({
      eventCode: "SOLDOUT-01",
      startsAt: "2027-02-01T10:00:00Z",
      seatsAvailable: 0,
      ticketPrice: 750,
    });
    const sameTimeIdA = await insertEventRow({
      eventCode: "SAME-A",
      startsAt: "2027-03-01T10:00:00Z",
      ticketPrice: 1200,
    });
    const sameTimeIdB = await insertEventRow({
      eventCode: "SAME-B",
      startsAt: "2027-03-01T10:00:00Z",
      ticketPrice: 1500,
    });
    const laterId = await insertEventRow({
      eventCode: "LATER-01",
      startsAt: "2027-04-01T10:00:00Z",
      ticketPrice: 2000,
    });

    const expectedSameTimeOrder = [sameTimeIdA, sameTimeIdB].sort();
    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(200);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 50,
      total: 4,
      totalPages: 1,
    });

    const returnedIds = response.body.events.map((e: { id: string }) => e.id);
    expect(returnedIds).toEqual([
      soldOutId,
      expectedSameTimeOrder[0],
      expectedSameTimeOrder[1],
      laterId,
    ]);
    for (const event of response.body.events) {
      expect(typeof event.ticketPrice).toBe("number");
      expect(typeof event.seatsAvailable).toBe("number");
    }
  });

  it("paginates 51 events across page 1 (50) and page 2 (1) with total 51 and totalPages 2", async () => {
    const baseMs = Date.parse("2027-06-01T00:00:00Z");
    for (let i = 1; i <= 51; i++) {
      await insertEventRow({
        eventCode: `EVT-${String(i).padStart(3, "0")}`,
        startsAt: new Date(baseMs + i * 60_000).toISOString(),
      });
    }

    const app = createApp();
    const userToken = makeToken("user");

    const page1Res = await request(app)
      .get("/api/events?page=1")
      .set("Authorization", `Bearer ${userToken}`);
    expect(page1Res.status).toBe(200);
    expect(page1Res.body.events).toHaveLength(50);
    expect(page1Res.body.pagination).toEqual({
      page: 1,
      limit: 50,
      total: 51,
      totalPages: 2,
    });

    const page2Res = await request(app)
      .get("/api/events?page=2")
      .set("Authorization", `Bearer ${userToken}`);
    expect(page2Res.status).toBe(200);
    expect(page2Res.body.events).toHaveLength(1);
    expect(page2Res.body.pagination).toEqual({
      page: 2,
      limit: 50,
      total: 51,
      totalPages: 2,
    });

    const allIds = [
      ...page1Res.body.events.map((e: { id: string }) => e.id),
      ...page2Res.body.events.map((e: { id: string }) => e.id),
    ];
    expect(new Set(allIds).size).toBe(51);
  });

  it("never repeats or drops events with identical startsAt across pages", async () => {
    const sharedStartsAt = "2027-08-01T15:00:00Z";
    const insertedIds: string[] = [];
    for (let i = 1; i <= 5; i++) {
      insertedIds.push(
        await insertEventRow({
          eventCode: `TIE-${i}`,
          startsAt: sharedStartsAt,
        }),
      );
    }

    const app = createApp();
    const userToken = makeToken("user");

    const p1 = await request(app)
      .get("/api/events?page=1&limit=2")
      .set("Authorization", `Bearer ${userToken}`);
    const p2 = await request(app)
      .get("/api/events?page=2&limit=2")
      .set("Authorization", `Bearer ${userToken}`);
    const p3 = await request(app)
      .get("/api/events?page=3&limit=2")
      .set("Authorization", `Bearer ${userToken}`);

    expect(p1.status).toBe(200);
    expect(p2.status).toBe(200);
    expect(p3.status).toBe(200);
    expect(p1.body.events).toHaveLength(2);
    expect(p2.body.events).toHaveLength(2);
    expect(p3.body.events).toHaveLength(1);

    const collectedIds = [
      ...p1.body.events.map((e: { id: string }) => e.id),
      ...p2.body.events.map((e: { id: string }) => e.id),
      ...p3.body.events.map((e: { id: string }) => e.id),
    ];
    expect(collectedIds).toEqual(insertedIds.sort());
  });

  it("returns 200 with an empty list when page is past the end", async () => {
    await insertEventRow({
      eventCode: "ONLY-1",
      startsAt: "2027-09-01T10:00:00Z",
    });
    await insertEventRow({
      eventCode: "ONLY-2",
      startsAt: "2027-09-02T10:00:00Z",
    });

    const app = createApp();
    const userToken = makeToken("user");

    const response = await request(app)
      .get("/api/events?page=3&limit=2")
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      events: [],
      pagination: {
        page: 3,
        limit: 2,
        total: 2,
        totalPages: 1,
      },
    });
  });

  it("returns 400 for invalid pagination query params (page=0, page=abc, limit=0, limit=51)", async () => {
    const app = createApp();
    const userToken = makeToken("user");

    const badQueries = [
      "page=0",
      "page=abc",
      "page=-1",
      "limit=0",
      "limit=51",
      "limit=1.5",
    ];

    for (const query of badQueries) {
      const response = await request(app)
        .get(`/api/events?${query}`)
        .set("Authorization", `Bearer ${userToken}`);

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
});
