"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { buildLoginRedirectUrl } from "@/lib/redirect";

interface ProtectedRouteProps {
  children: ReactNode;
  requireAdmin?: boolean;
}

function ProtectedRouteInner({
  children,
  requireAdmin = false,
}: ProtectedRouteProps) {
  const { user, token, isHydrated, isSigningOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const search = searchParams.toString();
  const isAuthenticated = Boolean(token && user);
  const hasRequiredRole = !requireAdmin || user?.role === "admin";

  useEffect(() => {
    if (!isHydrated || isSigningOut) {
      return;
    }

    if (!isAuthenticated) {
      router.replace(buildLoginRedirectUrl(pathname || "/", search));
      return;
    }

    if (!hasRequiredRole) {
      router.replace("/events");
    }
  }, [
    hasRequiredRole,
    isAuthenticated,
    isHydrated,
    isSigningOut,
    pathname,
    router,
    search,
  ]);

  if (!isHydrated || isSigningOut || !isAuthenticated || !hasRequiredRole) {
    return null;
  }

  return <>{children}</>;
}

export function ProtectedRoute({
  children,
  requireAdmin = false,
}: ProtectedRouteProps) {
  return (
    <Suspense fallback={null}>
      <ProtectedRouteInner requireAdmin={requireAdmin}>
        {children}
      </ProtectedRouteInner>
    </Suspense>
  );
}
