import { DatabaseError } from "pg";
import { pool } from "../db/pool.js";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  createdAt: Date;
}

export interface UserRecord extends PublicUser {
  passwordHash: string;
}

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash: string;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("Email is already registered");
  }
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  role: "user" | "admin";
  created_at: Date;
}

interface UserWithPasswordRow extends UserRow {
  password_hash: string;
}

export async function findUserByEmail(
  email: string,
): Promise<UserRecord | null> {
  const result = await pool.query<UserWithPasswordRow>(
    `SELECT id, name, email, role, created_at, password_hash
     FROM users
     WHERE email = $1`,
    [email],
  );
  const row = result.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    passwordHash: row.password_hash,
  };
}

async function insertUser(
  input: CreateUserInput,
  role: "user" | "admin",
): Promise<PublicUser> {
  try {
    const result = await pool.query<UserRow>(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role, created_at`,
      [input.name, input.email, input.passwordHash, role],
    );
    const row = result.rows[0];
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      createdAt: row.created_at,
    };
  } catch (error) {
    if (
      error instanceof DatabaseError &&
      error.code === "23505" &&
      error.constraint === "users_email_unique"
    ) {
      throw new DuplicateEmailError();
    }
    throw error;
  }
}

export async function createAdminUser(
  input: CreateUserInput,
): Promise<PublicUser> {
  return insertUser(input, "admin");
}

export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  return insertUser(input, "user");
}
