export interface EnvConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const jwtSecret = source.JWT_SECRET?.trim() ?? "";
  if (jwtSecret.length === 0) {
    throw new Error("JWT_SECRET environment variable is required");
  }

  return {
    nodeEnv: source.NODE_ENV ?? "development",
    port: Number(source.PORT ?? 3000),
    databaseUrl:
      source.DATABASE_URL ??
      "postgres://postgres:postgres@localhost:5433/tickets_dev",
    jwtSecret,
  };
}
