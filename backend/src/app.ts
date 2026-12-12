import express from "express";
import { pool } from "./db/pool.js";

export const app = express();

app.use(express.json());

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.status(200).json({ status: "ok" });
});
