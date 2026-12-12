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

const TEST_JWT_SECRET = "test-jwt-secret-for-events-search";

function makeToken(role: "user" | "admin"): string {
  return jwt.sign({ sub: randomUUID(), role }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

async function insertEventRow(options: {
  eventCode: string;
  name: string;
  venue: string;
  category?: string;
  startsAt: string;
  ticketPrice: number;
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
      options.name,
      options.venue,
      options.category ?? "concert",
      options.startsAt,
      options.ticketPrice,
      options.seatsAvailable ?? 50,
      options.deletedAt ?? null,
    ],
  );
  return res.rows[0].id;
}

describe("GET /api/events/search", () => {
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

    const response = await request(app).get("/api/events/search?name=Rock");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("behaves like the list endpoint when no filters are given", async () => {
    const idEarly = await insertEventRow({
      eventCode: "SRCH-1",
      name: "Jazz Evening",
      venue: "Blue Hall",
      category: "concert",
      startsAt: "2027-03-01T18:00:00Z",
      ticketPrice: 500,
    });
    const idLate = await insertEventRow({
      eventCode: "SRCH-2",
      name: "Tech Summit",
      venue: "Expo Center",
      category: "conference",
      startsAt: "2027-04-01T09:00:00Z",
      ticketPrice: 1200,
    });

    const app = createApp();
    const token = makeToken("user");

    const response = await request(app)
      .get("/api/events/search")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.events.map((e: { id: string }) => e.id)).toEqual([
      idEarly,
      idLate,
    ]);
    expect(response.body.pagination).toEqual({
      page: 1,
      limit: 50,
      total: 2,
      totalPages: 1,
    });
  });

  it("ignores empty filter values such as name=", async () => {
    const id = await insertEventRow({
      eventCode: "EMPTY-1",
      name: "Acoustic Night",
      venue: "Club One",
      category: "concert",
      startsAt: "2027-05-01T18:00:00Z",
      ticketPrice: 400,
    });

    const app = createApp();
    const token = makeToken("user");

    const response = await request(app)
      .get(
        "/api/events/search?name=&venue=&category=&from=&to=&minPrice=&maxPrice=",
      )
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.events.map((e: { id: string }) => e.id)).toEqual([id]);
    expect(response.body.pagination.total).toBe(1);
  });

  it("filters by each parameter individually and treats from, to, minPrice, maxPrice inclusively", async () => {
    const id1 = await insertEventRow({
      eventCode: "IND-1",
      name: "Midnight Rock Show",
      venue: "Mumbai Dome",
      category: "concert",
      startsAt: "2027-06-10T10:00:00+05:30",
      ticketPrice: 500,
    });
    const id2 = await insertEventRow({
      eventCode: "IND-2",
      name: "Cloud Conf",
      venue: "Bengaluru Center",
      category: "conference",
      startsAt: "2027-06-15T12:00:00+05:30",
      ticketPrice: 1000,
    });
    const id3 = await insertEventRow({
      eventCode: "IND-3",
      name: "City Derby",
      venue: "Delhi Stadium",
      category: "sports",
      startsAt: "2027-06-20T18:00:00+05:30",
      ticketPrice: 1500,
    });

    const app = createApp();
    const token = makeToken("user");

    const byName = await request(app)
      .get("/api/events/search?name=rock")
      .set("Authorization", `Bearer ${token}`);
    expect(byName.status).toBe(200);
    expect(byName.body.events.map((e: { id: string }) => e.id)).toEqual([id1]);

    const byVenue = await request(app)
      .get("/api/events/search?venue=bengaluru")
      .set("Authorization", `Bearer ${token}`);
    expect(byVenue.status).toBe(200);
    expect(byVenue.body.events.map((e: { id: string }) => e.id)).toEqual([id2]);

    const byCategory = await request(app)
      .get("/api/events/search?category=sports")
      .set("Authorization", `Bearer ${token}`);
    expect(byCategory.status).toBe(200);
    expect(byCategory.body.events.map((e: { id: string }) => e.id)).toEqual([
      id3,
    ]);

    const fromEncoded = encodeURIComponent("2027-06-10T10:00:00+05:30");
    const toEncoded = encodeURIComponent("2027-06-15T12:00:00+05:30");
    const byDateRange = await request(app)
      .get(`/api/events/search?from=${fromEncoded}&to=${toEncoded}`)
      .set("Authorization", `Bearer ${token}`);
    expect(byDateRange.status).toBe(200);
    expect(byDateRange.body.events.map((e: { id: string }) => e.id)).toEqual([
      id1,
      id2,
    ]);

    const byPriceRange = await request(app)
      .get("/api/events/search?minPrice=500&maxPrice=1000")
      .set("Authorization", `Bearer ${token}`);
    expect(byPriceRange.status).toBe(200);
    expect(byPriceRange.body.events.map((e: { id: string }) => e.id)).toEqual([
      id1,
      id2,
    ]);
  });

  it("combines multiple filters with AND and reflects filtered totals in pagination", async () => {
    const match1 = await insertEventRow({
      eventCode: "CMB-1",
      name: "Indie Rock Fest",
      venue: "Phoenix Arena",
      category: "concert",
      startsAt: "2027-07-01T19:00:00+05:30",
      ticketPrice: 800,
    });
    const match2 = await insertEventRow({
      eventCode: "CMB-2",
      name: "Classic Rock Live",
      venue: "Phoenix Club",
      category: "concert",
      startsAt: "2027-07-05T19:00:00+05:30",
      ticketPrice: 900,
    });
    await insertEventRow({
      eventCode: "CMB-3",
      name: "Rock Theater",
      venue: "Phoenix Stage",
      category: "theatre",
      startsAt: "2027-07-03T19:00:00+05:30",
      ticketPrice: 850,
    });
    await insertEventRow({
      eventCode: "CMB-4",
      name: "VIP Rock Gala",
      venue: "Phoenix Hall",
      category: "concert",
      startsAt: "2027-07-04T19:00:00+05:30",
      ticketPrice: 5000,
    });

    const app = createApp();
    const token = makeToken("user");
    const fromEncoded = encodeURIComponent("2027-07-01T00:00:00+05:30");
    const toEncoded = encodeURIComponent("2027-07-10T00:00:00+05:30");

    const page1 = await request(app)
      .get(
        `/api/events/search?name=rock&venue=phoenix&category=concert&from=${fromEncoded}&to=${toEncoded}&minPrice=500&maxPrice=1000&page=1&limit=1`,
      )
      .set("Authorization", `Bearer ${token}`);

    expect(page1.status).toBe(200);
    expect(page1.body.events.map((e: { id: string }) => e.id)).toEqual([
      match1,
    ]);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    const page2 = await request(app)
      .get(
        `/api/events/search?name=rock&venue=phoenix&category=concert&from=${fromEncoded}&to=${toEncoded}&minPrice=500&maxPrice=1000&page=2&limit=1`,
      )
      .set("Authorization", `Bearer ${token}`);

    expect(page2.status).toBe(200);
    expect(page2.body.events.map((e: { id: string }) => e.id)).toEqual([
      match2,
    ]);
    expect(page2.body.pagination).toEqual({
      page: 2,
      limit: 1,
      total: 2,
      totalPages: 2,
    });
  });

  it("escapes literal %, _, and backslash in name and venue", async () => {
    const percentId = await insertEventRow({
      eventCode: "ESC-PCT",
      name: "100% Live",
      venue: "Main Hall",
      startsAt: "2027-08-01T18:00:00Z",
      ticketPrice: 500,
    });
    await insertEventRow({
      eventCode: "ESC-NOPCT",
      name: "1000 Live",
      venue: "Main Hall",
      startsAt: "2027-08-02T18:00:00Z",
      ticketPrice: 500,
    });

    const underscoreId = await insertEventRow({
      eventCode: "ESC-UND",
      name: "rock_01 show",
      venue: "Main Hall",
      startsAt: "2027-08-03T18:00:00Z",
      ticketPrice: 500,
    });
    await insertEventRow({
      eventCode: "ESC-NOUND",
      name: "rockA01 show",
      venue: "Main Hall",
      startsAt: "2027-08-04T18:00:00Z",
      ticketPrice: 500,
    });

    const backslashId = await insertEventRow({
      eventCode: "ESC-BSL",
      name: "Normal Show",
      venue: "Stage\\A",
      startsAt: "2027-08-05T18:00:00Z",
      ticketPrice: 500,
    });
    await insertEventRow({
      eventCode: "ESC-NOBSL",
      name: "Normal Show",
      venue: "StageA",
      startsAt: "2027-08-06T18:00:00Z",
      ticketPrice: 500,
    });

    const app = createApp();
    const token = makeToken("user");

    const pctRes = await request(app)
      .get(`/api/events/search?name=${encodeURIComponent("100%")}`)
      .set("Authorization", `Bearer ${token}`);
    expect(pctRes.status).toBe(200);
    expect(pctRes.body.events.map((e: { id: string }) => e.id)).toEqual([
      percentId,
    ]);

    const undRes = await request(app)
      .get(`/api/events/search?name=${encodeURIComponent("rock_01")}`)
      .set("Authorization", `Bearer ${token}`);
    expect(undRes.status).toBe(200);
    expect(undRes.body.events.map((e: { id: string }) => e.id)).toEqual([
      underscoreId,
    ]);

    const bslRes = await request(app)
      .get(`/api/events/search?venue=${encodeURIComponent("Stage\\A")}`)
      .set("Authorization", `Bearer ${token}`);
    expect(bslRes.status).toBe(200);
    expect(bslRes.body.events.map((e: { id: string }) => e.id)).toEqual([
      backslashId,
    ]);
  });

  it("never returns past or deleted events regardless of the date range", async () => {
    await insertEventRow({
      eventCode: "PAST-S1",
      name: "Past Rock",
      venue: "Arena",
      startsAt: "2020-06-01T18:00:00+05:30",
      ticketPrice: 500,
    });
    await insertEventRow({
      eventCode: "DEL-S1",
      name: "Deleted Rock",
      venue: "Arena",
      startsAt: "2027-06-01T18:00:00+05:30",
      ticketPrice: 500,
      deletedAt: "2025-01-01T00:00:00Z",
    });
    const futureId = await insertEventRow({
      eventCode: "FUT-S1",
      name: "Future Rock",
      venue: "Arena",
      startsAt: "2027-06-02T18:00:00+05:30",
      ticketPrice: 500,
    });

    const app = createApp();
    const token = makeToken("user");
    const fromEncoded = encodeURIComponent("2019-01-01T00:00:00+05:30");
    const toEncoded = encodeURIComponent("2028-01-01T00:00:00+05:30");

    const response = await request(app)
      .get(`/api/events/search?name=rock&from=${fromEncoded}&to=${toEncoded}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.events.map((e: { id: string }) => e.id)).toEqual([
      futureId,
    ]);
  });

  it("returns 400 for invalid ranges, repeated params, unknown category, non-integer price, or bad pagination", async () => {
    const app = createApp();
    const token = makeToken("user");
    const fromLate = encodeURIComponent("2027-08-10T10:00:00+05:30");
    const toEarly = encodeURIComponent("2027-08-01T10:00:00+05:30");

    const badQueries = [
      "minPrice=500&maxPrice=400",
      `from=${fromLate}&to=${toEarly}`,
      "name=a&name=b",
      "category=music",
      "minPrice=10.5",
      "maxPrice=abc",
      "minPrice=-1",
      "from=2027-08-01T10:00:00",
      "to=2027-02-30T10:00:00Z",
      "page=0",
      "limit=51",
    ];

    for (const query of badQueries) {
      const response = await request(app)
        .get(`/api/events/search?${query}`)
        .set("Authorization", `Bearer ${token}`);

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
