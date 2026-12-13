import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app.js";
import { loadEnv } from "../src/config/env.js";
import { errorHandler } from "../src/middleware/errorHandler.js";

describe("error handling and app/server split", () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = "test-secret-for-unit-tests";
  });

  afterEach(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it("fails at startup when JWT_SECRET is missing or blank", () => {
    expect(() => loadEnv({} as NodeJS.ProcessEnv)).toThrow(/JWT_SECRET/);
    expect(() =>
      loadEnv({ JWT_SECRET: "   " } as NodeJS.ProcessEnv),
    ).toThrow(/JWT_SECRET/);

    delete process.env.JWT_SECRET;
    expect(() => createApp()).toThrow(/JWT_SECRET/);
  });

  it("fails at startup in production when DATABASE_URL is missing or blank", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "production",
        JWT_SECRET: "prod-jwt-secret",
      } as NodeJS.ProcessEnv),
    ).toThrow(/DATABASE_URL/);

    expect(() =>
      loadEnv({
        NODE_ENV: "production",
        JWT_SECRET: "prod-jwt-secret",
        DATABASE_URL: "   ",
      } as NodeJS.ProcessEnv),
    ).toThrow(/DATABASE_URL/);
  });

  it("returns 404 with standard error format for unknown routes", async () => {
    const app = createApp();

    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: "NOT_FOUND",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 400 with standard error format for malformed JSON", async () => {
    const app = createApp();

    const response = await request(app)
      .post("/api/auth/register")
      .set("Content-Type", "application/json")
      .send('{"broken": ');

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "INVALID_JSON",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 400 with standard error format for Zod validation errors", async () => {
    const testApp = express();
    testApp.use(express.json());
    const bodySchema = z.object({
      email: z.string().email(),
      tickets: z.number().int().min(1),
    });
    testApp.post("/validate", (req, res) => {
      const parsed = bodySchema.parse(req.body);
      res.status(200).json(parsed);
    });
    testApp.use(errorHandler);

    const response = await request(testApp)
      .post("/validate")
      .send({ email: "not-an-email", tickets: 0 });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: expect.any(String),
        details: expect.arrayContaining([
          expect.objectContaining({
            path: expect.any(Array),
            message: expect.any(String),
          }),
        ]),
      },
    });
  });

  it("returns 500 without leaking internals for unexpected sync and async errors", async () => {
    const testApp = express();
    testApp.get("/sync-boom", () => {
      throw new Error("secret-db-password-sync");
    });
    testApp.get("/async-boom", async () => {
      throw new Error("secret-db-password-async");
    });
    testApp.use(errorHandler);

    const syncRes = await request(testApp).get("/sync-boom");
    expect(syncRes.status).toBe(500);
    expect(syncRes.body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
        details: null,
      },
    });
    expect(JSON.stringify(syncRes.body)).not.toContain(
      "secret-db-password-sync",
    );

    const asyncRes = await request(testApp).get("/async-boom");
    expect(asyncRes.status).toBe(500);
    expect(asyncRes.body).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "Internal server error",
        details: null,
      },
    });
    expect(JSON.stringify(asyncRes.body)).not.toContain(
      "secret-db-password-async",
    );
  });
});
