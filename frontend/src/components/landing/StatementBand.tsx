"use client";

import { RevealOnScroll } from "./RevealOnScroll";

const STATEMENT_POINTS = [
  {
    num: "01",
    text: "Search and filters",
    mark: (
      <path
        d="M4 12 L20 12 M12 4 L12 20 M6.5 6.5 L17.5 17.5 M17.5 6.5 L6.5 17.5"
        stroke="#E0F354"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    ),
  },
  {
    num: "02",
    text: "Live seat counts",
    mark: (
      <path
        d="M5 13 C6 7, 18 6, 19 12 C20 18, 8 20, 5 14"
        stroke="#E0F354"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    ),
  },
  {
    num: "03",
    text: "Price fixed at booking",
    mark: (
      <path
        d="M4 14 L10 19 L20 6"
        stroke="#E0F354"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    num: "04",
    text: "Cancel any time before the event starts",
    mark: (
      <path
        d="M5 9 C11 4, 19 10, 17 17 C15 21, 7 20, 6 15"
        stroke="#E0F354"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    ),
  },
] as const;

export function StatementBand() {
  return (
    <section className="w-full bg-pine text-cream py-20 md:py-28 px-5 md:px-12">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-14 lg:gap-20 items-start">
        <RevealOnScroll className="lg:w-7/12">
          <h2 className="font-display text-5xl sm:text-6xl lg:text-[76px] leading-[0.93] text-cream">
            A clear{" "}
            <span className="relative inline-block">
              standard
              <svg
                aria-hidden="true"
                viewBox="0 0 280 28"
                fill="none"
                className="pointer-events-none absolute left-0 -bottom-2.5 w-full h-5"
              >
                <path
                  d="M4 16 C78 6, 188 22, 276 9"
                  stroke="#E0F354"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
              </svg>
            </span>{" "}
            for booking attendance.
          </h2>
        </RevealOnScroll>

        <div className="lg:w-5/12 grid grid-cols-1 sm:grid-cols-2 gap-8 md:gap-10 w-full">
          {STATEMENT_POINTS.map((point) => (
            <RevealOnScroll
              key={point.num}
              className="border-t border-cream/20 pt-5"
            >
              <div className="flex items-center gap-2.5 mb-3">
                <svg
                  aria-hidden="true"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="shrink-0"
                >
                  {point.mark}
                </svg>
                <span className="font-mono-code text-xs text-lime">
                  {point.num}
                </span>
              </div>
              <p className="font-display text-xl md:text-2xl text-cream leading-snug m-0">
                {point.text}
              </p>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}
