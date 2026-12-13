"use client";

import { formatIstDateTime, formatPriceInr } from "@/lib/dates";
import type { MyBookingItemDto } from "@/lib/types";

export interface BookingCardProps {
  booking: MyBookingItemDto;
  onRequestCancel: (booking: MyBookingItemDto) => void;
}

export function BookingCard({ booking, onRequestCancel }: BookingCardProps) {
  const isCancelled = booking.status === "cancelled";
  const isDeletedEvent = booking.event.deleted;
  const isMuted = isCancelled || isDeletedEvent;

  return (
    <article
      className={`bg-cream border-2 border-forest/18 rounded-[20px] p-2.5 flex flex-col h-full ${
        isMuted ? "opacity-85" : ""
      }`}
    >
      <div
        className={`relative rounded-[14px] p-5 overflow-hidden flex flex-col justify-between min-h-[164px] ${
          isMuted ? "grayscale" : ""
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
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
          <span
            className={`font-mono-code text-[10px] px-3 py-1 rounded-full font-semibold uppercase tracking-widest ${
              isCancelled
                ? "bg-cream/70 text-pine"
                : "bg-cream text-forest"
            }`}
          >
            {isCancelled ? "Cancelled" : "Confirmed"}
          </span>

          {isDeletedEvent ? (
            <span className="font-mono-code text-[10px] bg-cream text-forest px-3 py-1 rounded-full font-semibold uppercase tracking-wider">
              Deleted event
            </span>
          ) : null}
        </div>

        <div className="relative z-10 mt-5">
          <h2 className="font-display text-2xl sm:text-3xl text-cream leading-[1.05] mb-1">
            {booking.event.name}
          </h2>
          <p className="text-xs text-cream/80 m-0">{booking.event.venue}</p>
        </div>
      </div>

      <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-mono-code text-lg font-semibold text-forest">
            {formatPriceInr(booking.totalPrice)}
          </span>
          <span className="font-mono-code text-xs uppercase text-forest/75">
            {booking.tickets} {booking.tickets === 1 ? "ticket" : "tickets"}
          </span>
        </div>

        <div className="h-px bg-forest/15" />

        <div className="flex flex-col gap-1 font-mono-code text-[11px] text-forest/80">
          <span className="uppercase">
            Event: {formatIstDateTime(booking.event.startsAt)}
          </span>
          <span className="uppercase text-forest/65">
            Booked: {formatIstDateTime(booking.bookedAt)}
          </span>
          {booking.cancelledAt ? (
            <span className="uppercase text-forest/65">
              Released: {formatIstDateTime(booking.cancelledAt)}
            </span>
          ) : null}
        </div>

        {booking.canCancel ? (
          <div className="mt-auto pt-2 flex justify-end">
            <button
              type="button"
              onClick={() => onRequestCancel(booking)}
              className="px-5 py-2 border-2 border-forest text-forest text-sm font-semibold rounded-full hover:bg-forest hover:text-cream transition-colors cursor-pointer"
            >
              Cancel booking
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
