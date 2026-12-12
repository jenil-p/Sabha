import argon2 from "argon2";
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

const TEST_JWT_SECRET = "test-jwt-secret-for-register";

describe("POST /api/auth/register", () => {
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

  it("registers a valid user, hashes password with argon2id, and returns 201 with user and HS256 2h token", async () => {
    const app = createApp();

    const response = await request(app).post("/api/auth/register").send({
      name: "  Alice Example  ",
      email: "  Alice@Example.com ",
      password: "correct-horse-battery",
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String),
        name: "Alice Example",
        email: "alice@example.com",
        role: "user",
        createdAt: expect.any(String),
      },
      token: expect.any(String),
    });
    expect(response.body.user).not.toHaveProperty("password_hash");
    expect(response.body.user).not.toHaveProperty("passwordHash");

    const decoded = jwt.verify(response.body.token, TEST_JWT_SECRET, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    expect(decoded.sub).toBe(response.body.user.id);
    expect(decoded.role).toBe("user");
    expect(decoded.exp! - decoded.iat!).toBe(7200);

    const dbRes = await testPool.query<{
      email: string;
      role: string;
      password_hash: string;
    }>("SELECT email, role, password_hash FROM users WHERE id = $1", [
      response.body.user.id,
    ]);
    expect(dbRes.rows).toHaveLength(1);
    expect(dbRes.rows[0].email).toBe("alice@example.com");
    expect(dbRes.rows[0].role).toBe("user");
    expect(dbRes.rows[0].password_hash.startsWith("$argon2id$")).toBe(true);
    await expect(
      argon2.verify(dbRes.rows[0].password_hash, "correct-horse-battery"),
    ).resolves.toBe(true);
  });

  it("ignores any role provided in the request body", async () => {
    const app = createApp();

    const response = await request(app).post("/api/auth/register").send({
      name: "Normal User",
      email: "normal@example.com",
      password: "valid-password-123",
      role: "admin",
    });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("user");

    const decoded = jwt.verify(response.body.token, TEST_JWT_SECRET, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    expect(decoded.role).toBe("user");
  });

  it("does not trim the password", async () => {
    const app = createApp();
    const rawPassword = "  abc123";

    const response = await request(app).post("/api/auth/register").send({
      name: "Space Password",
      email: "spacepass@example.com",
      password: rawPassword,
    });

    expect(response.status).toBe(201);

    const dbRes = await testPool.query<{ password_hash: string }>(
      "SELECT password_hash FROM users WHERE id = $1",
      [response.body.user.id],
    );
    await expect(
      argon2.verify(dbRes.rows[0].password_hash, rawPassword),
    ).resolves.toBe(true);
    await expect(
      argon2.verify(dbRes.rows[0].password_hash, rawPassword.trim()),
    ).resolves.toBe(false);
  });

  it("returns 400 when body is missing or Content-Type is not JSON", async () => {
    const app = createApp();

    const missingBodyRes = await request(app).post("/api/auth/register");
    expect(missingBodyRes.status).toBe(400);
    expect(missingBodyRes.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
        details: expect.any(Array),
      },
    });

    const nonJsonRes = await request(app)
      .post("/api/auth/register")
      .set("Content-Type", "text/plain")
      .send(
        '{"name":"Alice","email":"alice@example.com","password":"password123"}',
      );
    expect(nonJsonRes.status).toBe(400);
    expect(nonJsonRes.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
        details: expect.any(Array),
      },
    });
  });

  it("returns 400 for spaces-only name and out-of-range fields", async () => {
    const app = createApp();

    const invalidPayloads = [
      {
        name: "   ",
        email: "alice@example.com",
        password: "password123",
      },
      {
        name: "a".repeat(101),
        email: "alice@example.com",
        password: "password123",
      },
      {
        name: "Alice",
        email: "not-an-email",
        password: "password123",
      },
      {
        name: "Alice",
        email: `${"a".repeat(245)}@example.com`,
        password: "password123",
      },
      {
        name: "Alice",
        email: "alice@example.com",
        password: "short77",
      },
      {
        name: "Alice",
        email: "alice@example.com",
        password: "a".repeat(129),
      },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post("/api/auth/register")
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

  it('treats "User@Example.com " and "user@example.com" as the same email and returns 409', async () => {
    const app = createApp();

    const firstRes = await request(app).post("/api/auth/register").send({
      name: "First User",
      email: "User@Example.com ",
      password: "password123",
    });
    expect(firstRes.status).toBe(201);

    const secondRes = await request(app).post("/api/auth/register").send({
      name: "Second User",
      email: "user@example.com",
      password: "password123",
    });
    expect(secondRes.status).toBe(409);
    expect(secondRes.body).toEqual({
      error: {
        code: "EMAIL_ALREADY_EXISTS",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("produces one 201 and one 409 for two concurrent registrations with the same email", async () => {
    const app = createApp();

    const [resA, resB] = await Promise.all([
      request(app).post("/api/auth/register").send({
        name: "Concurrent A",
        email: "race@example.com",
        password: "password123",
      }),
      request(app).post("/api/auth/register").send({
        name: "Concurrent B",
        email: "RACE@EXAMPLE.COM",
        password: "password123",
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);

    const countRes = await testPool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM users WHERE email = $1",
      ["race@example.com"],
    );
    expect(countRes.rows[0]?.count).toBe(1);
  });
});
