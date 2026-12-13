import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim();
const fallbackUrl =
  process.env.NODE_ENV === "production"
    ? undefined
    : "postgres://postgres:postgres@localhost:5433/tickets_dev";

export const pool = new Pool({
  connectionString: databaseUrl || fallbackUrl,
});
