"use client";

import { RevealOnScroll } from "./RevealOnScroll";

const STEPS = [
  {
    num: "01",
    stubCode: "STEP-01",
    title: "Find an event",
    copy: "Filter by event name, venue, category, date range, or ticket budget in whole INR.",
    tilt: "md:-rotate-2",
  },
  {
    num: "02",
    stubCode: "STEP-02",
    title: "Choose tickets",
    copy: "See live remaining capacity and lock your exact seat price at the moment you book.",
    tilt: "md:rotate-2 md:translate-y-4",
  },
  {
    num: "03",
    stubCode: "STEP-03",
    title: "Manage your bookings",
    copy: "Keep upcoming passes in one place and cancel any booking before start time.",
    tilt: "md:-rotate-1",
  },
] as const;

export function HowItWorks() {
  return (
    <section className="w-full bg-cream border-t border-forest/15 py-16 md:py-24 px-5 md:px-12 overflow-hidden">
      <div className="max-w-7xl mx-auto">
        <RevealOnScroll className="mb-12 md:mb-16">
          <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-3">
            How it works
          </span>
          <h2 className="font-display text-4xl sm:text-5xl md:text-6xl text-forest leading-[0.98]">
            Three clear steps
          </h2>
        </RevealOnScroll>

        <div className="relative pt-4 md:pt-8">
          {/* Desktop dashed hand-drawn lime path arching cleanly across the tilted stubs */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 120"
            fill="none"
            className="hidden md:block pointer-events-none absolute left-0 right-0 -top-4 w-full h-[110px] z-20 overflow-visible"
          >
            <path
              d="M275 56 C355 -4, 415 0, 485 52"
              stroke="#E0F354"
              strokeWidth="5.5"
              strokeDasharray="10 10"
              strokeLinecap="round"
            />
            <path
              d="M472 36 L488 53 L467 57"
              stroke="#E0F354"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M715 54 C795 -4, 855 -2, 930 48"
              stroke="#E0F354"
              strokeWidth="5.5"
              strokeDasharray="10 10"
              strokeLinecap="round"
            />
            <path
              d="M916 33 L933 49 L912 54"
              stroke="#E0F354"
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10 items-stretch">
            {STEPS.map((step, index) => (
              <div key={step.num} className="relative flex flex-col">
                <RevealOnScroll className="flex-1 flex">
                  <article
                    className={`relative flex-1 rounded-[20px] bg-cream-tint border-2 border-forest/25 p-7 sm:p-8 flex flex-col justify-between shadow-[0_14px_30px_rgba(1,43,32,0.08)] ${step.tilt} motion-reduce:rotate-0 motion-reduce:translate-y-0 transition-transform`}
                  >
                    {/* Perforated side ticket notches */}
                    <span
                      aria-hidden="true"
                      className="absolute -left-3.5 top-[54%] -translate-y-1/2 w-6 h-6 rounded-full bg-cream border-r-2 border-forest/25"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute -right-3.5 top-[54%] -translate-y-1/2 w-6 h-6 rounded-full bg-cream border-l-2 border-forest/25"
                    />

                    <div className="flex items-start justify-between pb-6">
                      <span className="font-display text-[76px] sm:text-[92px] leading-[0.82] text-forest tracking-[-0.05em]">
                        {step.num}
                      </span>
                      <span className="font-mono-code text-[11px] uppercase px-3 py-1 rounded-full bg-forest text-cream">
                        {step.stubCode}
                      </span>
                    </div>

                    <div className="border-t-2 border-dashed border-forest/25 pt-5">
                      <h3 className="font-display text-2xl sm:text-3xl text-forest mb-2">
                        {step.title}
                      </h3>
                      <p className="text-[15px] text-forest/80 leading-relaxed m-0">
                        {step.copy}
                      </p>
                    </div>
                  </article>
                </RevealOnScroll>

                {/* Mobile vertical dashed hand-drawn lime path connector */}
                {index < STEPS.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className="flex md:hidden justify-center -my-2 py-1"
                  >
                    <svg width="36" height="44" viewBox="0 0 36 44" fill="none">
                      <path
                        d="M18 4 C28 16, 8 28, 18 40"
                        stroke="#E0F354"
                        strokeWidth="5"
                        strokeDasharray="6 6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
