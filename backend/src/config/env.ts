export interface EnvConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const nodeEnv = source.NODE_ENV?.trim() || "development";
  const jwtSecret = source.JWT_SECRET?.trim() ?? "";
  if (jwtSecret.length === 0) {
    throw new Error("JWT_SECRET environment variable is required");
  }

  const rawDatabaseUrl = source.DATABASE_URL?.trim() ?? "";
  if (nodeEnv === "production" && rawDatabaseUrl.length === 0) {
    throw new Error(
      "DATABASE_URL environment variable is required in production",
    );
  }

  return {
    nodeEnv,
    port: Number(source.PORT ?? 3000),
    databaseUrl:
      rawDatabaseUrl.length > 0
        ? rawDatabaseUrl
        : "postgres://postgres:postgres@localhost:5433/tickets_dev",
    jwtSecret,
  };
}
