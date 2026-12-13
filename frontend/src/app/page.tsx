"use client";

import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-forest text-cream flex flex-col">
      <Navbar variant="forest" />
      <main className="flex-1 flex flex-col items-center justify-center px-5 py-20 text-center">
        <h1 className="font-display text-5xl sm:text-7xl leading-[0.95] mb-6">
          Evenings worth keeping a seat for
        </h1>
        <Link
          href="/events"
          className="rounded-full bg-lime text-forest px-8 py-4 text-sm font-semibold no-underline hover:opacity-90 transition-opacity"
        >
          Browse events
        </Link>
      </main>
      <Footer />
    </div>
  );
}
