"use client";

import { RevealOnScroll } from "./RevealOnScroll";
import { StampButton } from "./StampButton";

export function ClosingCta() {
  return (
    <section className="w-full bg-lime text-forest py-20 md:py-28 px-5 md:px-12 overflow-hidden">
      <RevealOnScroll className="max-w-7xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-10 lg:gap-14">
        <div className="max-w-3xl text-center lg:text-left">
          <span className="font-mono-code text-xs uppercase tracking-widest text-forest/75 block mb-4">
            Ready to book
          </span>
          <h2 className="font-display text-5xl sm:text-6xl md:text-7xl lg:text-[88px] leading-[0.92] text-forest">
            Your next seat is waiting.
          </h2>
        </div>

        <div className="flex items-center gap-4 sm:gap-6 shrink-0">
          <svg
            aria-hidden="true"
            width="130"
            height="84"
            viewBox="0 0 140 86"
            fill="none"
            className="w-[82px] sm:w-[130px] h-auto shrink-0"
          >
            <path
              d="M8 14 C38 8, 56 46, 36 58 C18 68, 12 42, 34 34 C66 22, 92 62, 130 56"
              stroke="#015D47"
              strokeWidth="4.8"
              strokeLinecap="round"
            />
            <path
              d="M116 44 L132 56 L118 68"
              stroke="#015D47"
              strokeWidth="4.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <StampButton
            href="/events"
            label="Browse events"
            ringId="closing-stamp-ring"
            variant="forest"
          />
        </div>
      </RevealOnScroll>
    </section>
  );
}
