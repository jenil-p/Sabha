"use client";

import Link from "next/link";
import { RevealOnScroll } from "./RevealOnScroll";

const CATEGORY_TILES = [
  {
    name: "Concert",
    slug: "concert",
    code: "01",
    desc: "Live acoustics and outdoor amphitheatre nights",
    image: "/images/cat-concert.jpg",
    shape: "rounded-t-full rounded-b-[20px]",
  },
  {
    name: "Conference",
    slug: "conference",
    code: "02",
    desc: "Keynotes, panels, and focused auditorium sessions",
    image: "/images/cat-conference.jpg",
    shape: "rounded-[24px]",
  },
  {
    name: "Sports",
    slug: "sports",
    code: "03",
    desc: "Floodlit stadium matches and indoor finals",
    image: "/images/cat-sports.jpg",
    shape: "rounded-t-full rounded-b-[20px]",
  },
  {
    name: "Theatre",
    slug: "theatre",
    code: "04",
    desc: "Proscenium plays and contemporary stage revivals",
    image: "/images/cat-theatre.jpg",
    shape: "rounded-[24px]",
  },
  {
    name: "Other",
    slug: "other",
    code: "05",
    desc: "Independent markets, readings, and courtyard evenings",
    image: "/images/cat-other.jpg",
    shape: "rounded-t-full rounded-b-[20px]",
  },
] as const;

export function CategoryGrid() {
  return (
    <section
      id="categories"
      className="w-full bg-cream py-16 md:py-24 px-5 md:px-12"
    >
      <div className="max-w-7xl mx-auto">
        <RevealOnScroll className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div>
            <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-3">
              Five categories
            </span>
            <h2 className="font-display text-4xl sm:text-5xl md:text-6xl text-forest leading-[0.98]">
              Pick your room
            </h2>
          </div>
          <Link
            href="/events"
            className="self-start md:self-auto px-6 py-3 rounded-full border-2 border-forest text-forest text-sm font-semibold hover:bg-forest hover:text-cream transition-colors no-underline"
          >
            Explore all categories
          </Link>
        </RevealOnScroll>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-6 sm:gap-7">
          {CATEGORY_TILES.map((tile) => (
            <RevealOnScroll key={tile.slug}>
              <Link
                href={`/events?category=${tile.slug}`}
                className="group flex flex-col no-underline"
              >
                <div
                  className={`w-full aspect-[3/4] ${tile.shape} overflow-hidden border-2 border-forest bg-pine relative mb-4`}
                >
                  <img
                    src={tile.image}
                    alt={`${tile.name} atmosphere`}
                    className="w-full h-full object-cover group-hover:scale-105 motion-reduce:transform-none transition-transform duration-300"
                  />
                  <span className="font-mono-code text-[11px] uppercase bg-cream text-forest font-semibold px-3 py-1 rounded-full absolute bottom-3.5 left-3.5 border border-forest/20">
                    {tile.code}
                  </span>
                </div>
                <h3 className="font-display text-2xl md:text-[26px] text-forest leading-tight mb-1">
                  {tile.name}
                </h3>
                <p className="text-sm text-forest/75 leading-snug m-0">
                  {tile.desc}
                </p>
              </Link>
            </RevealOnScroll>
          ))}
        </div>
      </div>
    </section>
  );
}
