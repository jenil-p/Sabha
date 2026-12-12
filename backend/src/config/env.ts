export interface EnvConfig {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
}

export const env: EnvConfig = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 3000),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://postgres:postgres@localhost:5433/tickets_dev",
};
