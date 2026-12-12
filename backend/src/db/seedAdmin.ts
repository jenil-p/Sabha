import { pathToFileURL } from "node:url";
import { pool } from "./pool.js";
import { type SeedLogger } from "../services/adminSeedService.js";

export interface ClosablePool {
  end: () => Promise<void>;
}

export async function runSeedCli(
  _envSource: NodeJS.ProcessEnv = process.env,
  _logger: SeedLogger = console,
  _dbPool: ClosablePool = pool,
): Promise<number> {
  return 0;
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  runSeedCli().then((code) => {
    process.exitCode = code;
  });
}
