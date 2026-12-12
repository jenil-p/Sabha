import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "pg";
import { runner } from "node-pg-migrate";

const EXPECTED_TEST_DB = "tickets_test";
const DEFAULT_TEST_DB_URL =
  "postgres://postgres:postgres@localhost:5433/tickets_test";

function assertTestDatabaseName(dbName: string): void {
  if (dbName !== EXPECTED_TEST_DB) {
    throw new Error(
      `Refusing to reset database "${dbName}": only "${EXPECTED_TEST_DB}" may be reset.`,
    );
  }
}

export async function setup(): Promise<void> {
  const testDatabaseUrl =
    process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_DB_URL;
  const parsedUrl = new URL(testDatabaseUrl);
  const urlDbName = parsedUrl.pathname.replace(/^\//, "");

  assertTestDatabaseName(urlDbName);

  const client = new Client({ connectionString: testDatabaseUrl });
  await client.connect();

  try {
    const result = await client.query<{ current_database: string }>(
      "SELECT current_database() AS current_database",
    );
    const currentDb = result.rows[0]?.current_database ?? "";
    assertTestDatabaseName(currentDb);

    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");
  } finally {
    await client.end();
  }

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.resolve(currentDir, "../migrations");

  await runner({
    databaseUrl: testDatabaseUrl,
    dir: migrationsDir,
    direction: "up",
    migrationsTable: "pgmigrations",
    log: () => {},
  });
}
