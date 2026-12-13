"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PublicUser } from "@/lib/types";

export interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isHydrated: boolean;
  loginUser: (input: { email: string; password: string }) => Promise<void>;
  registerUser: (input: {
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  return (
    <AuthContext.Provider
      value={{
        user: null,
        token: null,
        isHydrated: true,
        async loginUser() {
          throw new Error("Not implemented");
        },
        async registerUser() {
          throw new Error("Not implemented");
        },
        signOut() {},
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
