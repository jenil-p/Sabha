import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { loadEnv } from "../config/env.js";
import { AppError } from "../middleware/errorHandler.js";
import {
  createUser,
  DuplicateEmailError,
  findUserByEmail,
  type PublicUser,
} from "../repositories/userRepository.js";

const DUMMY_PASSWORD_HASH_PROMISE = argon2.hash(
  "dummy-password-for-constant-timing",
  { type: argon2.argon2id },
);

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const { jwtSecret } = loadEnv();
  const userRecord = await findUserByEmail(input.email);
  const hashToVerify =
    userRecord?.passwordHash ?? (await DUMMY_PASSWORD_HASH_PROMISE);

  const passwordMatches = await argon2.verify(hashToVerify, input.password);
  if (!userRecord || !passwordMatches) {
    throw new AppError(
      401,
      "INVALID_CREDENTIALS",
      "Invalid email or password",
    );
  }

  const user: PublicUser = {
    id: userRecord.id,
    name: userRecord.name,
    email: userRecord.email,
    role: userRecord.role,
    createdAt: userRecord.createdAt,
  };

  const token = signAuthToken(user, jwtSecret);
  return { user, token };
}

function signAuthToken(user: PublicUser, jwtSecret: string): string {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, {
    algorithm: "HS256",
    expiresIn: "2h",
  });
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const { jwtSecret } = loadEnv();
  const passwordHash = await argon2.hash(input.password, {
    type: argon2.argon2id,
  });

  try {
    const user = await createUser({
      name: input.name,
      email: input.email,
      passwordHash,
    });

    const token = signAuthToken(user, jwtSecret);
    return { user, token };
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      throw new AppError(
        409,
        "EMAIL_ALREADY_EXISTS",
        "Email is already registered",
      );
    }
    throw error;
  }
}
