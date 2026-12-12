import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { loadEnv } from "../config/env.js";
import { AppError } from "./errorHandler.js";

export interface AuthenticatedUser {
  id: string;
  role: "user" | "admin";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(authorizationHeader: string | undefined): string {
  if (!authorizationHeader || !authorizationHeader.startsWith("Bearer ")) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }

  const token = authorizationHeader.slice("Bearer ".length).trim();
  if (token.length === 0 || /\s/.test(token)) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }

  return token;
}

function parseAuthenticatedUser(
  payload: string | jwt.JwtPayload,
): AuthenticatedUser {
  if (typeof payload !== "object" || payload === null) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid authentication token");
  }

  const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
  const role = payload.role;

  if (sub.length === 0 || (role !== "user" && role !== "admin")) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid authentication token");
  }

  return { id: sub, role };
}

export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const token = extractBearerToken(req.headers.authorization);
  const { jwtSecret } = loadEnv();

  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
  } catch {
    next(new AppError(401, "UNAUTHORIZED", "Invalid or expired token"));
    return;
  }

  req.user = parseAuthenticatedUser(decoded);
  next();
}

export function requireAdmin(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (!req.user) {
    next(new AppError(401, "UNAUTHORIZED", "Authentication required"));
    return;
  }

  if (req.user.role !== "admin") {
    next(new AppError(403, "FORBIDDEN", "Admin access required"));
    return;
  }

  next();
}
