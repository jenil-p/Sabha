"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  login as apiLogin,
  register as apiRegister,
  setTokenGetter,
  setUnauthorizedHandler,
} from "@/lib/api";
import { buildLoginRedirectUrl } from "@/lib/redirect";
import type { AuthResponse, PublicUser } from "@/lib/types";

const TOKEN_STORAGE_KEY = "sabha_token";
const USER_STORAGE_KEY = "sabha_user";

export interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isHydrated: boolean;
  isSigningOut: boolean;
  loginUser: (input: { email: string; password: string }) => Promise<void>;
  registerUser: (input: {
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): PublicUser | null {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "id" in parsed &&
      "email" in parsed &&
      "role" in parsed
    ) {
      return parsed as PublicUser;
    }
    return null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const tokenRef = useRef<string | null>(null);
  const routerRef = useRef(router);
  routerRef.current = router;
  const pathnameRef = useRef<string>(pathname || "/");
  pathnameRef.current = pathname || "/";

  const clearSession = useCallback(() => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    try {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
      window.localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }, []);

  const persistSession = useCallback((auth: AuthResponse) => {
    tokenRef.current = auth.token;
    setToken(auth.token);
    setUser(auth.user);
    try {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, auth.token);
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(auth.user));
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }, []);

  const signOut = useCallback(() => {
    setIsSigningOut(true);
    clearSession();
    routerRef.current.push("/");
  }, [clearSession]);

  useEffect(() => {
    if (isSigningOut && pathname === "/") {
      setIsSigningOut(false);
    }
  }, [isSigningOut, pathname]);

  const handleUnauthorized = useCallback(() => {
    clearSession();
    const search =
      typeof window !== "undefined" ? window.location.search : "";
    const target =
      pathnameRef.current === "/login"
        ? "/login"
        : buildLoginRedirectUrl(pathnameRef.current, search);
    routerRef.current.replace(target);
  }, [clearSession]);

  useEffect(() => {
    setTokenGetter(() => tokenRef.current);
    setUnauthorizedHandler(handleUnauthorized);

    try {
      const storedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
      const storedUser = readStoredUser();
      if (storedToken && storedUser) {
        tokenRef.current = storedToken;
        setToken(storedToken);
        setUser(storedUser);
      } else {
        clearSession();
      }
    } catch {
      clearSession();
    }
    setIsHydrated(true);
  }, [clearSession, handleUnauthorized]);

  const loginUser = useCallback(
    async (input: { email: string; password: string }) => {
      setIsSigningOut(false);
      const result = await apiLogin(input);
      persistSession(result);
    },
    [persistSession],
  );

  const registerUser = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      setIsSigningOut(false);
      const result = await apiRegister(input);
      persistSession(result);
    },
    [persistSession],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isHydrated,
      isSigningOut,
      loginUser,
      registerUser,
      signOut,
    }),
    [user, token, isHydrated, isSigningOut, loginUser, registerUser, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
