"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

interface NavbarProps {
  variant?: "cream" | "forest";
}

export function Navbar({ variant = "cream" }: NavbarProps) {
  const { user, signOut } = useAuth();
  const pathname = usePathname();
  const isForest = variant === "forest";

  const wrapperClass = isForest
    ? "w-full bg-forest text-cream border-b border-cream/15"
    : "w-full bg-cream text-forest border-b border-forest/15 sticky top-0 z-40";

  const linkBase = isForest
    ? "text-cream/90 hover:text-lime transition-colors no-underline whitespace-nowrap"
    : "text-forest/80 hover:text-forest transition-colors no-underline whitespace-nowrap";

  const activeLink = isForest
    ? "text-cream border-b-2 border-lime pb-0.5 no-underline whitespace-nowrap"
    : "text-forest border-b-2 border-forest pb-0.5 no-underline whitespace-nowrap";

  const pillClass = isForest
    ? "px-4 py-1.5 sm:px-5 sm:py-2 rounded-full border-2 border-cream text-cream hover:bg-cream hover:text-forest transition-colors no-underline whitespace-nowrap text-xs sm:text-sm font-semibold"
    : "px-4 py-1.5 sm:px-5 sm:py-2 rounded-full border-2 border-forest text-forest hover:bg-forest hover:text-cream transition-colors no-underline whitespace-nowrap text-xs sm:text-sm font-semibold";

  return (
    <header className={wrapperClass}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-12 py-4 sm:py-5 flex items-center justify-between gap-3">
        <Link
          href="/"
          className={`font-display text-2xl sm:text-3xl no-underline shrink-0 ${
            isForest ? "text-cream" : "text-forest"
          }`}
        >
          sabha.
        </Link>

        <nav
          aria-label="Primary"
          className="flex items-center gap-3 sm:gap-6 text-xs sm:text-[15px] font-medium"
        >
          <Link
            href="/events"
            className={pathname === "/events" ? activeLink : linkBase}
          >
            Events
          </Link>

          {user ? (
            <>
              <Link
                href="/bookings"
                className={pathname === "/bookings" ? activeLink : linkBase}
              >
                My Bookings
              </Link>
              {user.role === "admin" ? (
                <Link
                  href="/admin"
                  className={pathname === "/admin" ? activeLink : linkBase}
                >
                  Admin
                </Link>
              ) : null}
              <span
                aria-hidden="true"
                className={`hidden md:inline-block h-4 w-px ${
                  isForest ? "bg-cream/25" : "bg-forest/20"
                }`}
              />
              <span
                className={`hidden md:inline text-sm ${
                  isForest ? "text-cream/85" : "text-forest"
                }`}
              >
                {user.name}
              </span>
              <button type="button" onClick={signOut} className={pillClass}>
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className={pillClass}>
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
