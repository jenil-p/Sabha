"use client";

import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ProtectedRoute } from "@/components/ProtectedRoute";

export default function EventsPlaceholderPage() {
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-cream text-forest flex flex-col">
        <Navbar />
        <main className="flex-1 w-full max-w-7xl mx-auto px-5 md:px-12 py-16">
          <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-2">
            Catalogue
          </span>
          <h1 className="font-display text-4xl md:text-6xl text-forest leading-none mb-4">
            Upcoming Events
          </h1>
          <p className="text-base text-forest/75 max-w-xl">
            Event catalogue filters and ticket booking controls will be added in
            the next step.
          </p>
        </main>
        <Footer />
      </div>
    </ProtectedRoute>
  );
}
