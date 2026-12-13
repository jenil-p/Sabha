"use client";

import Link from "next/link";

const CATEGORIES = [
  { label: "Concert", slug: "concert" },
  { label: "Conference", slug: "conference" },
  { label: "Sports", slug: "sports" },
  { label: "Theatre", slug: "theatre" },
  { label: "Other", slug: "other" },
] as const;

export function CategoryMarquee() {
  return (
    <section
      aria-label="Event categories marquee"
      className="w-full bg-cream py-5 sm:py-7 overflow-hidden"
    >
      <div className="-rotate-[1.2deg] scale-[1.03] bg-lime border-y-2 border-forest py-3.5 overflow-hidden">
        <div className="marquee-track items-center">
          <div className="flex items-center shrink-0">
            {CATEGORIES.map((category) => (
              <Link
                key={category.slug}
                href={`/events?category=${category.slug}`}
                className="inline-flex items-center gap-5 sm:gap-7 px-4 sm:px-6 py-1 font-display text-lg sm:text-2xl uppercase tracking-[-0.02em] text-forest no-underline hover:opacity-75 transition-opacity"
              >
                <span>{category.label}</span>
                <span
                  aria-hidden="true"
                  className="w-2.5 h-2.5 rounded-full bg-forest inline-block"
                />
              </Link>
            ))}
            {CATEGORIES.map((category) => (
              <span
                key={`repeat-${category.slug}`}
                aria-hidden="true"
                className="inline-flex items-center gap-5 sm:gap-7 px-4 sm:px-6 py-1 font-display text-lg sm:text-2xl uppercase tracking-[-0.02em] text-forest"
              >
                <span>{category.label}</span>
                <span className="w-2.5 h-2.5 rounded-full bg-forest inline-block" />
              </span>
            ))}
          </div>

          <div className="marquee-duplicate flex items-center shrink-0" aria-hidden="true">
            {CATEGORIES.concat(CATEGORIES).map((category, idx) => (
              <span
                key={`dup-${category.slug}-${idx}`}
                className="inline-flex items-center gap-5 sm:gap-7 px-4 sm:px-6 py-1 font-display text-lg sm:text-2xl uppercase tracking-[-0.02em] text-forest"
              >
                <span>{category.label}</span>
                <span className="w-2.5 h-2.5 rounded-full bg-forest inline-block" />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
