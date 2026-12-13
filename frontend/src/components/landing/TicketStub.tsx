"use client";

interface TicketStubProps {
  category: string;
  code: string;
  title: string;
  venue: string;
  date: string;
  price: string;
  tone?: "pine" | "cream";
  className?: string;
}

export function TicketStub({
  category,
  code,
  title,
  venue,
  date,
  price,
  tone = "pine",
  className = "",
}: TicketStubProps) {
  const isPine = tone === "pine";
  const shellClass = isPine
    ? "bg-pine text-cream border-cream/25"
    : "bg-cream text-forest border-forest";
  const badgeClass = isPine
    ? "bg-cream text-forest"
    : "bg-forest text-cream";
  const mutedClass = isPine ? "text-cream/70" : "text-forest/70";
  const dividerClass = isPine ? "border-cream/20" : "border-forest/20";

  return (
    <div
      className={`rounded-[20px] border-2 ${shellClass} p-4 sm:p-5 shadow-[0_20px_42px_rgba(1,28,21,0.3)] relative overflow-hidden ${className}`}
    >
      {isPine ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none poster-rings"
        />
      ) : null}
      <div className="relative z-10 flex items-center justify-between gap-2 mb-3.5">
        <span
          className={`font-mono-code text-[10px] font-semibold uppercase px-2.5 py-1 rounded-full ${badgeClass}`}
        >
          {category}
        </span>
        <span className={`font-mono-code text-[10px] uppercase ${mutedClass}`}>
          {code}
        </span>
      </div>
      <h3 className="relative z-10 font-display text-lg sm:text-xl leading-[1.05] mb-1.5">
        {title}
      </h3>
      <p className={`relative z-10 text-xs ${mutedClass} mb-3.5 m-0`}>
        {venue}
      </p>
      <div
        className={`relative z-10 pt-2.5 border-t border-dashed ${dividerClass} flex items-center justify-between font-mono-code text-[11px]`}
      >
        <span>{date}</span>
        <span className="font-semibold">{price}</span>
      </div>
    </div>
  );
}
