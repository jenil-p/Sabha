"use client";

import { formatIstDateTime, formatPriceInr } from "@/lib/dates";
import type { EventDto } from "@/lib/types";

export interface EventCardProps {
  event: EventDto;
  onBook: (event: EventDto) => void;
  nowMs?: number;
}

export function EventCard({ event, onBook, nowMs }: EventCardProps) {
  const referenceNow = nowMs ?? Date.now();
  const hasStarted = Date.parse(event.startsAt) <= referenceNow;
  const isSoldOut = event.seatsAvailable <= 0;
  const isDisabled = isSoldOut || hasStarted;

  const buttonLabel = isSoldOut
    ? "Sold out"
    : hasStarted
      ? "Started"
      : "Book";

  const seatLabel =
    event.seatsAvailable === 1
      ? "1 seat left"
      : `${event.seatsAvailable} seats left`;

  return (
    <article
      className={`bg-cream border-2 border-forest/18 rounded-[20px] p-2.5 flex flex-col h-full ${
        isDisabled ? "opacity-80" : ""
      }`}
    >
      <div
        className={`relative rounded-[14px] p-5 overflow-hidden min-h-[184px] flex flex-col justify-between ${
          isDisabled ? "grayscale" : ""
        }`}
        style={{
          background:
            "linear-gradient(148deg, #015D47 0%, #013B2D 60%, #012B20 100%)",
        }}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none poster-rings"
        />
        <div className="flex justify-between items-start gap-2 relative z-10">
          <span className="font-mono-code text-[10px] bg-cream text-forest px-3 py-1 rounded-full font-semibold uppercase tracking-widest">
            {event.category.toUpperCase()}
          </span>
          <span className="font-mono-code text-[11px] text-cream/75 uppercase tracking-widest">
            {event.eventCode}
          </span>
        </div>
        <h3 className="font-display text-2xl sm:text-3xl text-cream relative z-10 mt-6 leading-[1.04]">
          {event.name}
        </h3>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        <h4 className="font-display text-xl text-forest mb-1">{event.name}</h4>
        <p className="text-forest/75 text-[14px] mb-5 m-0">{event.venue}</p>

        <div className="font-mono-code text-forest mt-auto">
          {event.ticketPrice === 0 ? (
            <span className="text-lg font-semibold">Free</span>
          ) : (
            <>
              <span className="text-lg font-semibold">
                {formatPriceInr(event.ticketPrice)}
              </span>{" "}
              <span className="text-[11px] text-forest/70 font-normal">
                per ticket
              </span>
            </>
          )}
        </div>

        <div className="h-px w-full bg-forest/15 my-4" />

        <div className="flex justify-between items-end gap-3">
          <div className="flex flex-col gap-1">
            <span className="font-mono-code text-[12px] text-forest font-medium uppercase">
              {formatIstDateTime(event.startsAt)}
            </span>
            <span className="font-mono-code text-[11px] text-forest/70 uppercase">
              {seatLabel}
            </span>
          </div>

          <button
            type="button"
            disabled={isDisabled}
            onClick={() => onBook(event)}
            className={
              isDisabled
                ? "px-5 py-2 bg-forest/10 text-forest/55 border border-forest/20 text-[14px] font-semibold rounded-full cursor-not-allowed shrink-0"
                : "px-6 py-2 bg-forest text-cream text-[14px] font-semibold rounded-full hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            }
          >
            {buttonLabel}
          </button>
        </div>
      </div>
    </article>
  );
}
