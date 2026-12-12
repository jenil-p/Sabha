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

const TEST_JWT_SECRET = "test-jwt-secret-for-login";

describe("POST /api/auth/login", () => {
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

  it("logs in a registered user with trimmed/lowercased email and returns 200 with HS256 2h token", async () => {
    const app = createApp();

    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Alice Example",
      email: "alice@example.com",
      password: "correct-horse-battery",
    });
    expect(registerRes.status).toBe(201);

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "  Alice@Example.com ",
      password: "correct-horse-battery",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body).toEqual({
      user: {
        id: registerRes.body.user.id,
        name: "Alice Example",
        email: "alice@example.com",
        role: "user",
        createdAt: expect.any(String),
      },
      token: expect.any(String),
    });
    expect(loginRes.body.user).not.toHaveProperty("password_hash");
    expect(loginRes.body.user).not.toHaveProperty("passwordHash");

    const decoded = jwt.verify(loginRes.body.token, TEST_JWT_SECRET, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    expect(decoded.sub).toBe(registerRes.body.user.id);
    expect(decoded.role).toBe("user");
    expect(decoded.exp! - decoded.iat!).toBe(7200);
  });

  it("includes admin role and correct sub in login token for admin users", async () => {
    const app = createApp();
    const passwordHash = await argon2.hash("admin-password-123", {
      type: argon2.argon2id,
    });
    const inserted = await testPool.query<{ id: string }>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, 'admin')
       RETURNING id`,
      ["Admin User", "admin@example.com", passwordHash],
    );
    const adminId = inserted.rows[0].id;

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "admin@example.com",
      password: "admin-password-123",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe("admin");

    const decoded = jwt.verify(loginRes.body.token, TEST_JWT_SECRET, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    expect(decoded.sub).toBe(adminId);
    expect(decoded.role).toBe("admin");
    expect(decoded.exp! - decoded.iat!).toBe(7200);
  });

  it("does not trim the password during login", async () => {
    const app = createApp();
    const rawPassword = "  spaced-pass  ";

    const registerRes = await request(app).post("/api/auth/register").send({
      name: "Space User",
      email: "space@example.com",
      password: rawPassword,
    });
    expect(registerRes.status).toBe(201);

    const okRes = await request(app).post("/api/auth/login").send({
      email: "space@example.com",
      password: rawPassword,
    });
    expect(okRes.status).toBe(200);

    const trimmedRes = await request(app).post("/api/auth/login").send({
      email: "space@example.com",
      password: rawPassword.trim(),
    });
    expect(trimmedRes.status).toBe(401);
  });

  it("returns 400 for missing fields, invalid email, or non-JSON body", async () => {
    const app = createApp();

    const missingBodyRes = await request(app).post("/api/auth/login");
    expect(missingBodyRes.status).toBe(400);
    expect(missingBodyRes.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
        details: expect.any(Array),
      },
    });

    const nonJsonRes = await request(app)
      .post("/api/auth/login")
      .set("Content-Type", "text/plain")
      .send('{"email":"alice@example.com","password":"password123"}');
    expect(nonJsonRes.status).toBe(400);
    expect(nonJsonRes.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
        details: expect.any(Array),
      },
    });

    const invalidPayloads = [
      {},
      { email: "alice@example.com" },
      { password: "password123" },
      { email: "alice@example.com", password: "" },
      { email: "not-an-email", password: "password123" },
    ];

    for (const payload of invalidPayloads) {
      const response = await request(app)
        .post("/api/auth/login")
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

  it("returns identical 401 status and body for unknown email and wrong password", async () => {
    const app = createApp();

    await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@example.com",
      password: "correct-password-123",
    });

    const unknownEmailRes = await request(app).post("/api/auth/login").send({
      email: "unknown@example.com",
      password: "some-password-123",
    });

    const wrongPasswordRes = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
      password: "wrong-password-123",
    });

    expect(unknownEmailRes.status).toBe(401);
    expect(wrongPasswordRes.status).toBe(401);
    expect(unknownEmailRes.body).toEqual({
      error: {
        code: "INVALID_CREDENTIALS",
        message: expect.any(String),
        details: null,
      },
    });
    expect(unknownEmailRes.status).toBe(wrongPasswordRes.status);
    expect(unknownEmailRes.body).toEqual(wrongPasswordRes.body);
  });

  it("runs argon2.verify on both unknown email and wrong password", async () => {
    const app = createApp();

    await request(app).post("/api/auth/register").send({
      name: "Alice",
      email: "alice@example.com",
      password: "correct-password-123",
    });

    const verifySpy = vi.spyOn(argon2, "verify");

    const unknownRes = await request(app).post("/api/auth/login").send({
      email: "unknown@example.com",
      password: "some-password-123",
    });
    expect(unknownRes.status).toBe(401);
    expect(verifySpy).toHaveBeenCalledTimes(1);

    verifySpy.mockClear();

    const wrongRes = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
      password: "wrong-password-123",
    });
    expect(wrongRes.status).toBe(401);
    expect(verifySpy).toHaveBeenCalledTimes(1);
  });
});
