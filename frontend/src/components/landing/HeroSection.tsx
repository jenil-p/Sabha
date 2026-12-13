"use client";

import { StampButton } from "./StampButton";
import { TicketStub } from "./TicketStub";

const HERO_POSTERS = [
  {
    category: "Concert",
    code: "RAGA-27",
    title: "Evening Sitar & Strings",
    venue: "Indiranagar Pavilion, Bengaluru",
    date: "15 AUG 2027",
    price: "INR 1,500",
    tone: "pine" as const,
  },
  {
    category: "Theatre",
    code: "STAGE-27",
    title: "Letters in the Rain",
    venue: "Matunga Studio Hall, Mumbai",
    date: "05 OCT 2027",
    price: "INR 800",
    tone: "cream" as const,
  },
  {
    category: "Conference",
    code: "SYS-27",
    title: "Systems in Practice",
    venue: "Banjara Forum, Hyderabad",
    date: "22 SEP 2027",
    price: "INR 1,200",
    tone: "cream" as const,
  },
];

export function HeroSection() {
  return (
    <section className="w-full min-h-[calc(100svh-68px)] bg-forest text-cream relative flex flex-col justify-between px-5 sm:px-8 lg:px-12 pt-8 sm:pt-12 pb-12 overflow-hidden">
      <div className="max-w-7xl w-full mx-auto my-auto relative py-4 sm:py-8">
        <div className="relative flex flex-col items-center text-center">
          <span className="font-mono-code text-[11px] sm:text-xs uppercase tracking-[0.18em] text-lime mb-5 sm:mb-7 relative z-20">
            Live rooms across India
          </span>

          {/* Posters stay on z-10 along outer frame edges on md+; headline holds z-20 so no letter is ever obscured */}
          <h1 className="font-display text-[42px] sm:text-[68px] lg:text-[92px] xl:text-[104px] leading-[0.94] text-cream max-w-4xl relative z-20">
            <span className="block">Evenings worth</span>
            <span className="block">keeping a</span>
            <span className="block">
              <span className="relative inline-block px-2 sm:px-3">
                <span>seat</span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 280 120"
                  fill="none"
                  className="pointer-events-none absolute -left-[16%] -top-[14%] w-[132%] h-[128%] overflow-visible"
                >
                  <path
                    d="M22 68 C16 26, 98 10, 174 16 C248 22, 270 56, 250 84 C228 112, 94 114, 28 84 C6 74, 14 34, 96 24"
                    stroke="#E0F354"
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span> for</span>
            </span>
          </h1>

          {/* Desktop / Tablet flanking ticket posters clipping only outer edge margins */}
          <div className="hidden md:block absolute -left-8 lg:-left-4 top-[14%] w-[224px] lg:w-[238px] z-10 -rotate-6">
            <TicketStub {...HERO_POSTERS[0]} />
          </div>
          <div className="hidden md:block absolute -right-8 lg:-right-4 -top-4 w-[224px] lg:w-[242px] z-10 rotate-6">
            <TicketStub {...HERO_POSTERS[1]} />
          </div>
          <div className="hidden lg:block absolute left-[12%] -bottom-32 w-[236px] z-10 rotate-3">
            <TicketStub {...HERO_POSTERS[2]} />
          </div>
        </div>

        {/* 375px / small mobile posters cleanly below headline so letters never hide or overflow */}
        <div className="grid grid-cols-2 gap-3 mt-8 md:hidden relative z-10">
          <TicketStub
            {...HERO_POSTERS[0]}
            className="-rotate-2 p-3.5 text-left"
          />
          <TicketStub
            {...HERO_POSTERS[1]}
            className="rotate-2 mt-3 p-3.5 text-left"
          />
        </div>

        {/* Curly lime arrow pointing into the circular lime stamp CTA */}
        <div className="mt-8 sm:mt-14 lg:mt-20 flex items-center justify-end gap-4 sm:gap-6 relative z-30 lg:pr-8">
          <svg
            aria-hidden="true"
            width="132"
            height="82"
            viewBox="0 0 140 86"
            fill="none"
            className="w-[88px] sm:w-[132px] h-auto shrink-0"
          >
            <path
              d="M8 14 C38 8, 56 46, 36 58 C18 68, 12 42, 34 34 C66 22, 92 62, 130 56"
              stroke="#E0F354"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M116 44 L132 56 L118 68"
              stroke="#E0F354"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <StampButton
            href="/events"
            label="Browse events"
            ringId="hero-stamp-ring"
            variant="lime"
          />
        </div>
      </div>
    </section>
  );
}
