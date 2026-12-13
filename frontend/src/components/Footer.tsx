"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";

export function Footer() {
  const { user } = useAuth();

  return (
    <footer className="w-full bg-pine text-cream pt-14 md:pt-20 flex flex-col mt-auto overflow-hidden">
      <div className="max-w-7xl w-full mx-auto px-5 md:px-12">
        <div className="flex flex-col md:flex-row justify-between gap-10 mb-12 md:mb-16">
          <div className="max-w-xs">
            <div className="font-display text-3xl text-cream mb-3">sabha.</div>
            <p className="text-sm text-cream/75 leading-relaxed m-0">
              Great nights do not just happen.
              <br />
              Find the ones worth showing up for.
            </p>
          </div>

          <div className="flex flex-wrap gap-12 sm:gap-24">
            <div className="flex flex-col gap-3.5">
              <span className="font-mono-code text-[11px] uppercase tracking-wider text-cream/60">
                Explore
              </span>
              <Link
                href="/events"
                className="text-sm text-cream hover:text-lime transition-colors no-underline"
              >
                All events
              </Link>
              <Link
                href="/events?category=concert"
                className="text-sm text-cream hover:text-lime transition-colors no-underline"
              >
                Live music
              </Link>
            </div>

            <div className="flex flex-col gap-3.5">
              <span className="font-mono-code text-[11px] uppercase tracking-wider text-cream/60">
                Account
              </span>
              {user ? (
                <Link
                  href="/bookings"
                  className="text-sm text-cream hover:text-lime transition-colors no-underline"
                >
                  My Bookings
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    className="text-sm text-cream hover:text-lime transition-colors no-underline"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/register"
                    className="text-sm text-cream hover:text-lime transition-colors no-underline"
                  >
                    Create account
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-cream/15 py-6 flex justify-center text-center">
          <span className="text-xs text-cream/65">
            Copyright 2027 Sabha. Built for live rooms.
          </span>
        </div>
      </div>

      <div className="w-full overflow-hidden flex items-end justify-center pt-2 px-0">
        <span
          aria-hidden="true"
          className="font-display block w-full text-center select-none text-transparent bg-clip-text bg-cover bg-[center_58%] brightness-110 contrast-105 leading-[0.74] text-[28vw] md:text-[31vw] tracking-[-0.06em] translate-y-[10%] md:translate-y-[12%]"
          style={{
            backgroundImage: "url('/images/hero-auditorium.jpg')",
          }}
        >
          sabha.
        </span>
      </div>
    </footer>
  );
}
