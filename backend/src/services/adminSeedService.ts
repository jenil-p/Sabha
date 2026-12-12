export interface SeedLogger {
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
}

export interface SeedAdminOptions {
  env?: NodeJS.ProcessEnv;
  logger?: SeedLogger;
}

export async function seedAdmin(_options: SeedAdminOptions = {}): Promise<void> {
  // Stub for red phase
}
