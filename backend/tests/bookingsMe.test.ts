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
  vi,
} from "vitest";
import { createApp } from "../src/app.js";
import { pool as appPool } from "../src/db/pool.js";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/tickets_test";

const testPool = new Pool({
  connectionString: TEST_DATABASE_URL,
});

const TEST_JWT_SECRET = "test-jwt-secret-for-bookings-me";

async function insertUser(): Promise<{ id: string; token: string }> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'user')
     RETURNING id`,
    ["User", `me-${randomUUID()}@example.com`, "hash"],
  );
  const id = res.rows[0].id;
  const token = jwt.sign({ sub: id, role: "user" }, TEST_JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
  return { id, token };
}

async function insertEvent(options: {
  eventCode: string;
  name?: string;
  venue?: string;
  startsAt: string;
  ticketPrice?: number;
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
     VALUES ($1, $2, $3, 'concert', $4, $5, 100, $6)
     RETURNING id`,
    [
      options.eventCode,
      options.name ?? "Concert",
      options.venue ?? "Arena",
      options.startsAt,
      options.ticketPrice ?? 500,
      options.deletedAt ?? null,
    ],
  );
  return res.rows[0].id;
}

async function insertBooking(options: {
  userId: string;
  eventId: string;
  tickets?: number;
  totalPrice?: number;
  status?: "confirmed" | "cancelled";
  bookedAt: string;
  cancelledAt?: string | null;
}): Promise<string> {
  const res = await testPool.query<{ id: string }>(
    `INSERT INTO bookings (
       user_id,
       event_id,
       tickets,
       total_price,
       status,
       booked_at,
       cancelled_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      options.userId,
      options.eventId,
      options.tickets ?? 2,
      options.totalPrice ?? 1000,
      options.status ?? "confirmed",
      options.bookedAt,
      options.cancelledAt ?? null,
    ],
  );
  return res.rows[0].id;
}

describe("GET /api/bookings/me", () => {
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
    vi.restoreAllMocks();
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

    const response = await request(app).get("/api/bookings/me");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns empty list with total 0 and totalPages 0 when caller has no bookings", async () => {
    const { token } = await insertUser();
    const otherUser = await insertUser();
    const eventId = await insertEvent({
      eventCode: "ME-EMPTY-1",
      startsAt: "2027-08-01T18:00:00Z",
    });
    await insertBooking({
      userId: otherUser.id,
      eventId,
      bookedAt: "2026-06-01T10:00:00Z",
    });

    const app = createApp();
    const response = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      bookings: [],
      pagination: {
        page: 1,
        limit: 50,
        total: 0,
        totalPages: 0,
      },
    });
  });

  it("returns only caller bookings (ignoring userId query param), newest first with id tie-breaker, with numeric prices", async () => {
    const caller = await insertUser();
    const otherUser = await insertUser();

    const eventId = await insertEvent({
      eventCode: "ME-ORD-1",
      name: "Rock Live",
      venue: "City Hall",
      startsAt: "2027-08-01T18:00:00Z",
      ticketPrice: 1200,
    });

    const oldest = await insertBooking({
      userId: caller.id,
      eventId,
      tickets: 1,
      totalPrice: 1200,
      bookedAt: "2026-06-01T10:00:00Z",
    });
    const tieA = await insertBooking({
      userId: caller.id,
      eventId,
      tickets: 2,
      totalPrice: 2400,
      bookedAt: "2026-06-02T10:00:00Z",
    });
    const tieB = await insertBooking({
      userId: caller.id,
      eventId,
      tickets: 3,
      totalPrice: 3600,
      bookedAt: "2026-06-02T10:00:00Z",
    });
    const newest = await insertBooking({
      userId: caller.id,
      eventId,
      tickets: 4,
      totalPrice: 4800,
      bookedAt: "2026-06-03T10:00:00Z",
    });
    await insertBooking({
      userId: otherUser.id,
      eventId,
      bookedAt: "2026-06-04T10:00:00Z",
    });

    const expectedTieOrder = [tieA, tieB].sort().reverse();
    const app = createApp();

    const response = await request(app)
      .get(`/api/bookings/me?userId=${otherUser.id}`)
      .set("Authorization", `Bearer ${caller.token}`);

    expect(response.status).toBe(200);
    expect(response.body.bookings.map((b: { id: string }) => b.id)).toEqual([
      newest,
      expectedTieOrder[0],
      expectedTieOrder[1],
      oldest,
    ]);
    expect(response.body.bookings[0]).toEqual({
      id: newest,
      userId: caller.id,
      eventId,
      tickets: 4,
      totalPrice: 4800,
      status: "confirmed",
      bookedAt: expect.any(String),
      cancelledAt: null,
      canCancel: true,
      event: {
        id: eventId,
        name: "Rock Live",
        venue: "City Hall",
        startsAt: expect.any(String),
        ticketPrice: 1200,
        deleted: false,
      },
    });
    expect(typeof response.body.bookings[0].totalPrice).toBe("number");
    expect(typeof response.body.bookings[0].event.ticketPrice).toBe("number");
  });

  it("includes deleted event bookings with deleted=true and canCancel=false, and computes canCancel for cancelled/past bookings", async () => {
    const caller = await insertUser();

    const upcomingEvent = await insertEvent({
      eventCode: "ME-UP",
      startsAt: "2027-08-01T18:00:00Z",
    });
    const pastEvent = await insertEvent({
      eventCode: "ME-PAST",
      startsAt: "2020-08-01T18:00:00Z",
    });
    const deletedEvent = await insertEvent({
      eventCode: "ME-DEL",
      startsAt: "2027-09-01T18:00:00Z",
      deletedAt: "2026-01-01T00:00:00Z",
    });

    const upcomingConfirmedId = await insertBooking({
      userId: caller.id,
      eventId: upcomingEvent,
      status: "confirmed",
      bookedAt: "2026-06-04T10:00:00Z",
    });
    const upcomingCancelledId = await insertBooking({
      userId: caller.id,
      eventId: upcomingEvent,
      status: "cancelled",
      bookedAt: "2026-06-03T10:00:00Z",
      cancelledAt: "2026-06-03T11:00:00Z",
    });
    const pastConfirmedId = await insertBooking({
      userId: caller.id,
      eventId: pastEvent,
      status: "confirmed",
      bookedAt: "2026-06-02T10:00:00Z",
    });
    const deletedEventBookingId = await insertBooking({
      userId: caller.id,
      eventId: deletedEvent,
      status: "confirmed",
      bookedAt: "2026-06-01T10:00:00Z",
    });

    const app = createApp();
    const response = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${caller.token}`);

    expect(response.status).toBe(200);
    const byId = new Map(
      response.body.bookings.map(
        (b: { id: string; canCancel: boolean; event: { deleted: boolean } }) => [
          b.id,
          b,
        ],
      ),
    );

    expect(byId.get(upcomingConfirmedId)).toMatchObject({
      canCancel: true,
      event: { deleted: false },
    });
    expect(byId.get(upcomingCancelledId)).toMatchObject({
      canCancel: false,
      event: { deleted: false },
    });
    expect(byId.get(pastConfirmedId)).toMatchObject({
      canCancel: false,
      event: { deleted: false },
    });
    expect(byId.get(deletedEventBookingId)).toMatchObject({
      canCancel: false,
      event: { deleted: true },
    });
  });

  it("paginates 51 bookings across page 1 (50) and page 2 (1), and rejects invalid pagination", async () => {
    const caller = await insertUser();
    const eventId = await insertEvent({
      eventCode: "ME-PAG-1",
      startsAt: "2027-08-01T18:00:00Z",
    });

    const baseMs = Date.parse("2026-01-01T00:00:00Z");
    for (let i = 1; i <= 51; i++) {
      await insertBooking({
        userId: caller.id,
        eventId,
        bookedAt: new Date(baseMs + i * 60_000).toISOString(),
      });
    }

    const app = createApp();

    const page1 = await request(app)
      .get("/api/bookings/me?page=1")
      .set("Authorization", `Bearer ${caller.token}`);
    expect(page1.status).toBe(200);
    expect(page1.body.bookings).toHaveLength(50);
    expect(page1.body.pagination).toEqual({
      page: 1,
      limit: 50,
      total: 51,
      totalPages: 2,
    });

    const page2 = await request(app)
      .get("/api/bookings/me?page=2")
      .set("Authorization", `Bearer ${caller.token}`);
    expect(page2.status).toBe(200);
    expect(page2.body.bookings).toHaveLength(1);
    expect(page2.body.pagination).toEqual({
      page: 2,
      limit: 50,
      total: 51,
      totalPages: 2,
    });

    for (const bad of ["page=0", "limit=51", "page=abc"]) {
      const badRes = await request(app)
        .get(`/api/bookings/me?${bad}`)
        .set("Authorization", `Bearer ${caller.token}`);
      expect(badRes.status).toBe(400);
    }
  });

  it("fetches bookings in a single SQL query (no N+1)", async () => {
    const caller = await insertUser();
    const eventId = await insertEvent({
      eventCode: "ME-NO-N1",
      startsAt: "2027-08-01T18:00:00Z",
    });

    for (let i = 0; i < 5; i++) {
      await insertBooking({
        userId: caller.id,
        eventId,
        bookedAt: `2026-06-0${i + 1}T10:00:00Z`,
      });
    }

    const app = createApp();
    const querySpy = vi.spyOn(appPool, "query");

    const response = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${caller.token}`);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toHaveLength(5);
    expect(querySpy).toHaveBeenCalledTimes(1);
  });
});
