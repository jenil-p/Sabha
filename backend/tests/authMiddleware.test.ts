import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  authenticate,
  requireAdmin,
} from "../src/middleware/authMiddleware.js";
import { errorHandler } from "../src/middleware/errorHandler.js";

const TEST_JWT_SECRET = "test-jwt-secret-for-middleware";

function buildTestApp() {
  const app = express();
  app.disable("x-powered-by");

  app.get("/protected", authenticate, (req, res) => {
    res.status(200).json({ user: req.user });
  });

  app.get("/admin", authenticate, requireAdmin, (req, res) => {
    res.status(200).json({ ok: true, user: req.user });
  });

  app.get("/admin-direct", requireAdmin, (req, res) => {
    res.status(200).json({ ok: true, user: req.user });
  });

  app.use(errorHandler);
  return app;
}

function base64UrlEncode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

describe("authenticate and requireAdmin middleware", () => {
  const originalJwtSecret = process.env.JWT_SECRET;

  beforeEach(() => {
    process.env.JWT_SECRET = TEST_JWT_SECRET;
  });

  afterEach(() => {
    if (originalJwtSecret === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = originalJwtSecret;
    }
  });

  it("authenticates a valid HS256 token and attaches req.user", async () => {
    const app = buildTestApp();
    const token = jwt.sign({ sub: "user-123", role: "user" }, TEST_JWT_SECRET, {
      algorithm: "HS256",
      expiresIn: "2h",
    });

    const response = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: "user-123",
        role: "user",
      },
    });
  });

  it("returns 401 when Authorization header is missing", async () => {
    const app = buildTestApp();

    const response = await request(app).get("/protected");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 401 when Bearer scheme is missing or token is empty", async () => {
    const app = buildTestApp();
    const validToken = jwt.sign(
      { sub: "user-123", role: "user" },
      TEST_JWT_SECRET,
      { algorithm: "HS256", expiresIn: "2h" },
    );

    const badHeaders = [
      validToken,
      `Token ${validToken}`,
      `Basic ${validToken}`,
      "Bearer",
      "Bearer ",
      "Bearer    ",
    ];

    for (const header of badHeaders) {
      const response = await request(app)
        .get("/protected")
        .set("Authorization", header);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: "UNAUTHORIZED",
          message: expect.any(String),
          details: null,
        },
      });
    }
  });

  it("returns 401 for malformed, wrongly signed, wrong-alg, or expired tokens", async () => {
    const app = buildTestApp();

    const wrongSecretToken = jwt.sign(
      { sub: "user-123", role: "user" },
      "wrong-secret",
      { algorithm: "HS256", expiresIn: "2h" },
    );
    const wrongAlgToken = jwt.sign(
      { sub: "user-123", role: "user" },
      TEST_JWT_SECRET,
      { algorithm: "HS384", expiresIn: "2h" },
    );
    const expiredToken = jwt.sign(
      { sub: "user-123", role: "user" },
      TEST_JWT_SECRET,
      { algorithm: "HS256", expiresIn: -10 },
    );

    for (const token of [
      "not.a.valid.jwt",
      wrongSecretToken,
      wrongAlgToken,
      expiredToken,
    ]) {
      const response = await request(app)
        .get("/protected")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: "UNAUTHORIZED",
          message: expect.any(String),
          details: null,
        },
      });
    }
  });

  it('returns 401 for an unsigned token (alg "none")', async () => {
    const app = buildTestApp();
    const now = Math.floor(Date.now() / 1000);
    const unsignedToken = `${base64UrlEncode({
      alg: "none",
      typ: "JWT",
    })}.${base64UrlEncode({
      sub: "user-123",
      role: "admin",
      iat: now,
      exp: now + 3600,
    })}.`;

    const response = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${unsignedToken}`);

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("returns 401 for a signed token with missing sub or invalid role", async () => {
    const app = buildTestApp();

    const invalidPayloads = [
      { role: "user" },
      { sub: "", role: "user" },
      { sub: "   ", role: "user" },
      { sub: "user-123" },
      { sub: "user-123", role: "superadmin" },
    ];

    for (const payload of invalidPayloads) {
      const token = jwt.sign(payload, TEST_JWT_SECRET, {
        algorithm: "HS256",
        expiresIn: "2h",
      });
      const response = await request(app)
        .get("/protected")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(401);
      expect(response.body).toEqual({
        error: {
          code: "UNAUTHORIZED",
          message: expect.any(String),
          details: null,
        },
      });
    }
  });

  it("requireAdmin returns 401 without a preceding authenticated user", async () => {
    const app = buildTestApp();

    const response = await request(app).get("/admin-direct");

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: "UNAUTHORIZED",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("requireAdmin returns 403 for a non-admin user", async () => {
    const app = buildTestApp();
    const userToken = jwt.sign(
      { sub: "user-123", role: "user" },
      TEST_JWT_SECRET,
      { algorithm: "HS256", expiresIn: "2h" },
    );

    const response = await request(app)
      .get("/admin")
      .set("Authorization", `Bearer ${userToken}`);

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      error: {
        code: "FORBIDDEN",
        message: expect.any(String),
        details: null,
      },
    });
  });

  it("requireAdmin allows an admin user", async () => {
    const app = buildTestApp();
    const adminToken = jwt.sign(
      { sub: "admin-1", role: "admin" },
      TEST_JWT_SECRET,
      { algorithm: "HS256", expiresIn: "2h" },
    );

    const response = await request(app)
      .get("/admin")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      ok: true,
      user: {
        id: "admin-1",
        role: "admin",
      },
    });
  });
});
