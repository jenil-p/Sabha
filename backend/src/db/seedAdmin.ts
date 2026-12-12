import { pathToFileURL } from "node:url";
import { seedAdmin, type SeedLogger } from "../services/adminSeedService.js";
import { pool } from "./pool.js";

export interface ClosablePool {
  end: () => Promise<void>;
}

export async function runSeedCli(
  envSource: NodeJS.ProcessEnv = process.env,
  logger: SeedLogger = console,
  dbPool: ClosablePool = pool,
): Promise<number> {
  try {
    await seedAdmin({ env: envSource, logger });
    return 0;
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown admin seed error";
    logger.error(`Admin seed failed: ${message}`);
    return 1;
  } finally {
    await dbPool.end();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runSeedCli().then((code) => {
    process.exitCode = code;
  });
}
