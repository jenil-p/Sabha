"use client";

import Link from "next/link";

interface StampButtonProps {
  href?: string;
  label?: string;
  ringId: string;
  variant?: "lime" | "forest";
  sizeClass?: string;
}

export function StampButton({
  href = "/events",
  label = "Browse events",
  ringId,
  variant = "lime",
  sizeClass = "w-[136px] h-[136px] sm:w-[164px] sm:h-[164px]",
}: StampButtonProps) {
  const isLime = variant === "lime";
  const circleClass = isLime
    ? "bg-lime text-forest shadow-[0_18px_40px_rgba(1,28,21,0.38)]"
    : "bg-forest text-lime shadow-[0_18px_40px_rgba(1,43,32,0.28)]";
  const strokeColor = isLime ? "#015D47" : "#E0F354";
  const lines = label.split(" ");

  return (
    <Link
      href={href}
      aria-label={label}
      className={`group relative inline-flex items-center justify-center ${sizeClass} rounded-full ${circleClass} hover:scale-105 transition-transform shrink-0 no-underline`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="stamp-spin absolute inset-1.5 w-[calc(100%-12px)] h-[calc(100%-12px)] pointer-events-none"
      >
        <defs>
          <path
            id={ringId}
            d="M 90, 90 m -68, 0 a 68,68 0 1,1 136,0 a 68,68 0 1,1 -136,0"
          />
        </defs>
        <text
          fill={strokeColor}
          fontFamily="var(--font-jetbrains), monospace"
          fontSize="11"
          fontWeight="600"
          letterSpacing="2.8"
        >
          <textPath href={`#${ringId}`} startOffset="0%">
            BROWSE EVENTS • INR • SABHA • LIVE SEATS •
          </textPath>
        </text>
      </svg>
      <span className="relative z-10 flex flex-col items-center text-center leading-none px-3">
        <span className="font-display text-[15px] sm:text-[17px] uppercase tracking-[-0.02em]">
          {lines.map((word, index) => (
            <span key={word}>
              {word}
              {index < lines.length - 1 ? <br /> : null}
            </span>
          ))}
        </span>
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          className="mt-1.5"
        >
          <path
            d="M5 12H19M19 12L13 6M19 12L13 18"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </Link>
  );
}
