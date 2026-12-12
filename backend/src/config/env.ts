export interface EnvConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  return {
    nodeEnv: source.NODE_ENV ?? "development",
    port: Number(source.PORT ?? 3000),
    databaseUrl:
      source.DATABASE_URL ??
      "postgres://postgres:postgres@localhost:5433/tickets_dev",
    jwtSecret: source.JWT_SECRET ?? "",
  };
}
