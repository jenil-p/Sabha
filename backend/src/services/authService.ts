import type { PublicUser } from "../repositories/userRepository.js";

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export async function registerUser(_input: RegisterInput): Promise<AuthResult> {
  throw new Error("Not implemented");
}
