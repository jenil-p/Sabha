import express, { type Express } from "express";
import { loadEnv } from "./config/env.js";
import { pool } from "./db/pool.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAuthRouter } from "./routes/authRoutes.js";
import { createBookingRouter } from "./routes/bookingRoutes.js";
import { createEventRouter } from "./routes/eventRoutes.js";

export function createApp(): Express {
  loadEnv();

  const app = express();
  app.disable("x-powered-by");

  app.use(express.json());

  app.get("/health", async (_req, res) => {
    await pool.query("SELECT 1");
    res.status(200).json({ status: "ok" });
  });

  app.use("/api/auth", createAuthRouter());
  app.use("/api/events", createEventRouter());
  app.use("/api/bookings", createBookingRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
