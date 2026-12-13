import argon2 from "argon2";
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
import { runSeedCli } from "../src/db/seedAdmin.js";
import { seedAdmin, type SeedLogger } from "../src/services/adminSeedService.js";

const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgres://postgres:postgres@localhost:5433/tickets_test";

const testPool = new Pool({
  connectionString: TEST_DATABASE_URL,
});

const TEST_JWT_SECRET = "test-jwt-secret-for-admin-seed";

function createSpyLogger() {
  const messages: string[] = [];
  const logger: SeedLogger = {
    info: vi.fn((msg: string) => {
      messages.push(msg);
    }),
    warn: vi.fn((msg: string) => {
      messages.push(msg);
    }),
    error: vi.fn((msg: string) => {
      messages.push(msg);
    }),
  };
  return { logger, messages };
}

describe("admin seed", () => {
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

  it("seeds admin with trimmed and lowercased ADMIN_EMAIL, argon2id hash, allows login, and never logs password", async () => {
    const { logger, messages } = createSpyLogger();
    const adminPassword = "super-secret-admin-password";

    await seedAdmin({
      env: {
        ADMIN_EMAIL: "  Admin@Example.com ",
        ADMIN_PASSWORD: adminPassword,
      },
      logger,
    });

    const dbRes = await testPool.query<{
      email: string;
      role: string;
      password_hash: string;
    }>("SELECT email, role, password_hash FROM users WHERE email = $1", [
      "admin@example.com",
    ]);
    expect(dbRes.rows).toHaveLength(1);
    expect(dbRes.rows[0].role).toBe("admin");
    expect(dbRes.rows[0].password_hash.startsWith("$argon2id$")).toBe(true);
    await expect(
      argon2.verify(dbRes.rows[0].password_hash, adminPassword),
    ).resolves.toBe(true);

    const app = createApp();
    const loginRes = await request(app).post("/api/auth/login").send({
      email: "admin@example.com",
      password: adminPassword,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.role).toBe("admin");
    expect(loginRes.body.user.email).toBe("admin@example.com");

    expect(messages.join("\n")).not.toContain(adminPassword);
  });

  it("is idempotent: running twice leaves one admin and keeps the stored password hash unchanged", async () => {
    const { logger } = createSpyLogger();

    await seedAdmin({
      env: {
        ADMIN_EMAIL: "admin@example.com",
        ADMIN_PASSWORD: "first-admin-password",
      },
      logger,
    });

    const firstRes = await testPool.query<{
      id: string;
      password_hash: string;
    }>("SELECT id, password_hash FROM users WHERE email = $1", [
      "admin@example.com",
    ]);
    expect(firstRes.rows).toHaveLength(1);
    const firstHash = firstRes.rows[0].password_hash;

    await seedAdmin({
      env: {
        ADMIN_EMAIL: "ADMIN@example.com",
        ADMIN_PASSWORD: "second-admin-password",
      },
      logger,
    });

    const secondRes = await testPool.query<{
      id: string;
      password_hash: string;
    }>("SELECT id, password_hash FROM users WHERE email = $1", [
      "admin@example.com",
    ]);
    expect(secondRes.rows).toHaveLength(1);
    expect(secondRes.rows[0].id).toBe(firstRes.rows[0].id);
    expect(secondRes.rows[0].password_hash).toBe(firstHash);
  });

  it("does not promote an existing normal user and logs a clear warning without the password", async () => {
    const app = createApp();
    const userPassword = "normal-user-password";
    const adminPasswordAttempt = "admin-attempt-secret";

    const regRes = await request(app).post("/api/auth/register").send({
      name: "Regular User",
      email: "regular@example.com",
      password: userPassword,
    });
    expect(regRes.status).toBe(201);

    const { logger, messages } = createSpyLogger();
    await seedAdmin({
      env: {
        ADMIN_EMAIL: "regular@example.com",
        ADMIN_PASSWORD: adminPasswordAttempt,
      },
      logger,
    });

    const dbRes = await testPool.query<{
      role: string;
      password_hash: string;
    }>("SELECT role, password_hash FROM users WHERE email = $1", [
      "regular@example.com",
    ]);
    expect(dbRes.rows).toHaveLength(1);
    expect(dbRes.rows[0].role).toBe("user");
    await expect(
      argon2.verify(dbRes.rows[0].password_hash, userPassword),
    ).resolves.toBe(true);

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(messages.join("\n")).not.toContain(adminPasswordAttempt);
  });

  it("skips with a warning, exits 0, and closes the pool when both variables are missing", async () => {
    const { logger } = createSpyLogger();
    const mockPool = { end: vi.fn(async () => {}) };

    const exitCode = await runSeedCli({}, logger, mockPool);

    expect(exitCode).toBe(0);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(mockPool.end).toHaveBeenCalledTimes(1);

    const countRes = await testPool.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM users",
    );
    expect(countRes.rows[0]?.count).toBe(0);
  });

  it("exits with code 1 and closes the pool in production when admin credentials are missing", async () => {
    const { logger } = createSpyLogger();
    const mockPool = { end: vi.fn(async () => {}) };

    const exitCode = await runSeedCli(
      { NODE_ENV: "production" },
      logger,
      mockPool,
    );

    expect(exitCode).toBe(1);
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(mockPool.end).toHaveBeenCalledTimes(1);
  });

  it("exits with code 1, logs an error without password, and closes the pool when only one variable is set or validation fails", async () => {
    const invalidCases: Array<{
      env: NodeJS.ProcessEnv;
      secretValue?: string;
    }> = [
      { env: { ADMIN_EMAIL: "admin@example.com" } },
      {
        env: { ADMIN_PASSWORD: "only-password-secret" },
        secretValue: "only-password-secret",
      },
      {
        env: {
          ADMIN_EMAIL: "not-an-email",
          ADMIN_PASSWORD: "valid-password-123",
        },
        secretValue: "valid-password-123",
      },
      {
        env: {
          ADMIN_EMAIL: `${"a".repeat(245)}@example.com`,
          ADMIN_PASSWORD: "valid-password-123",
        },
        secretValue: "valid-password-123",
      },
      {
        env: {
          ADMIN_EMAIL: "admin@example.com",
          ADMIN_PASSWORD: "short77",
        },
        secretValue: "short77",
      },
      {
        env: {
          ADMIN_EMAIL: "admin@example.com",
          ADMIN_PASSWORD: "       ",
        },
      },
      {
        env: {
          ADMIN_EMAIL: "admin@example.com",
          ADMIN_PASSWORD: "a".repeat(129),
        },
        secretValue: "a".repeat(129),
      },
    ];

    for (const testCase of invalidCases) {
      const { logger, messages } = createSpyLogger();
      const mockPool = { end: vi.fn(async () => {}) };

      const exitCode = await runSeedCli(testCase.env, logger, mockPool);

      expect(exitCode).toBe(1);
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(mockPool.end).toHaveBeenCalledTimes(1);
      if (testCase.secretValue) {
        expect(messages.join("\n")).not.toContain(testCase.secretValue);
      }
    }
  });
});
