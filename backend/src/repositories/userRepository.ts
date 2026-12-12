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

export async function createAdminUser(
  _input: CreateUserInput,
): Promise<PublicUser> {
  throw new Error("Not implemented");
}

export async function createUser(input: CreateUserInput): Promise<PublicUser> {
  try {
    const result = await pool.query<UserRow>(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role, created_at`,
      [input.name, input.email, input.passwordHash],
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
