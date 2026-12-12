import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details: unknown;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: unknown = null,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: unknown = null,
): void {
  res.status(statusCode).json({
    error: {
      code,
      message,
      details,
    },
  });
}

function isMalformedJsonError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: unknown }).status === 400 &&
    "body" in err
  );
}

export function notFoundHandler(
  _req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(new AppError(404, "NOT_FOUND", "Route not found"));
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (isMalformedJsonError(err)) {
    sendError(res, 400, "INVALID_JSON", "Malformed JSON request body");
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path,
      message: issue.message,
    }));
    sendError(res, 400, "VALIDATION_ERROR", "Validation failed", details);
    return;
  }

  sendError(res, 500, "INTERNAL_ERROR", "Internal server error");
}
