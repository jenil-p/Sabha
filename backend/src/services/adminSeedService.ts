import argon2 from "argon2";
import { z } from "zod";
import {
  createAdminUser,
  findUserByEmail,
} from "../repositories/userRepository.js";

export interface SeedLogger {
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
}

export interface SeedAdminOptions {
  env?: NodeJS.ProcessEnv;
  logger?: SeedLogger;
}

const adminEmailSchema = z.string().trim().toLowerCase().email().max(254);
const adminPasswordSchema = z.string().min(8).max(128);

export async function seedAdmin(options: SeedAdminOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const logger = options.logger ?? console;

  const rawEmail = env.ADMIN_EMAIL;
  const rawPassword = env.ADMIN_PASSWORD;
  const hasEmail = rawEmail !== undefined && rawEmail.trim().length > 0;
  const hasPassword = rawPassword !== undefined && rawPassword.length > 0;

  if (!hasEmail && !hasPassword) {
    if (env.NODE_ENV === "production") {
      throw new Error(
        "ADMIN_EMAIL and ADMIN_PASSWORD are required in production",
      );
    }

    logger.warn(
      "Admin seed skipped: ADMIN_EMAIL and ADMIN_PASSWORD are not set",
    );
    return;
  }

  if (!hasEmail || !hasPassword) {
    throw new Error(
      "Both ADMIN_EMAIL and ADMIN_PASSWORD must be set to seed an admin user",
    );
  }

  const emailResult = adminEmailSchema.safeParse(rawEmail);
  if (!emailResult.success) {
    throw new Error(
      "ADMIN_EMAIL must be a valid email address (max 254 characters)",
    );
  }

  const passwordResult = adminPasswordSchema.safeParse(rawPassword);
  if (!passwordResult.success) {
    throw new Error("ADMIN_PASSWORD must be between 8 and 128 characters");
  }

  const email = emailResult.data;
  const password = passwordResult.data;

  const existing = await findUserByEmail(email);
  if (existing) {
    if (existing.role === "admin") {
      logger.info(`Admin user already exists for ${email}; skipping seed`);
      return;
    }

    logger.warn(
      `Admin seed skipped: user ${email} already exists with role "${existing.role}" and was not promoted`,
    );
    return;
  }

  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
  });

  await createAdminUser({
    name: "Admin",
    email,
    passwordHash,
  });

  logger.info(`Seeded admin user for ${email}`);
}
