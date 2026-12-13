"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { ApiError, bookEvent } from "@/lib/api";
import { formatIstDateTime, formatPriceInr } from "@/lib/dates";
import type { BookingDto, EventDto } from "@/lib/types";

export interface BookingDialogProps {
  event: EventDto | null;
  onClose: () => void;
  onSuccess: (booking: BookingDto) => void;
  onUnavailableOrConflict: (
    eventId: string,
    message: string,
  ) => Promise<EventDto | null>;
}

export function BookingDialog({
  event,
  onClose,
  onSuccess,
  onUnavailableOrConflict,
}: BookingDialogProps) {
  const [tickets, setTickets] = useState(1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingDto | null>(
    null,
  );

  const eventId = event?.id ?? null;
  const maxSeats = Math.max(1, event?.seatsAvailable ?? 1);

  useEffect(() => {
    setTickets(1);
    setErrorMessage(null);
    setIsSubmitting(false);
    setConfirmedBooking(null);
  }, [eventId]);

  useEffect(() => {
    setTickets((prev) => Math.min(Math.max(1, prev), maxSeats));
  }, [maxSeats]);

  if (!event) {
    return null;
  }

  const canSubmit =
    event.seatsAvailable >= 1 &&
    tickets >= 1 &&
    tickets <= event.seatsAvailable &&
    !isSubmitting;

  const estimatedTotal = tickets * event.ticketPrice;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!event || !canSubmit) {
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const result = await bookEvent(event.id, tickets);
      setConfirmedBooking(result.booking);
      onSuccess(result.booking);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
        const refreshed = await onUnavailableOrConflict(event.id, err.message);
        if (refreshed) {
          setErrorMessage(err.message);
          setTickets((prev) =>
            Math.min(Math.max(1, prev), Math.max(1, refreshed.seatsAvailable)),
          );
        }
      } else if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Could not complete booking. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={Boolean(event)}
      onClose={onClose}
      titleId="booking-dialog-title"
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <span className="font-mono-code text-[11px] uppercase tracking-wider text-forest/70 block mb-1">
            {event.eventCode}
          </span>
          <h2
            id="booking-dialog-title"
            className="font-display text-2xl sm:text-3xl text-forest leading-tight"
          >
            {event.name}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          className="px-3 py-1 rounded-full border border-forest/25 text-xs font-semibold text-forest hover:bg-cream-tint cursor-pointer shrink-0"
        >
          Close
        </button>
      </div>

      <p className="text-sm text-forest/75 mb-1 m-0">{event.venue}</p>
      <p className="font-mono-code text-xs text-forest/75 mb-5">
        {formatIstDateTime(event.startsAt)}
      </p>

      {confirmedBooking ? (
        <div className="rounded-[14px] bg-cream-tint border border-forest/20 p-5 flex flex-col gap-3">
          <span className="font-mono-code text-xs uppercase tracking-wider text-forest font-semibold">
            Booking confirmed
          </span>
          <p className="text-sm text-forest m-0">
            Reserved {confirmedBooking.tickets}{" "}
            {confirmedBooking.tickets === 1 ? "ticket" : "tickets"}.
          </p>
          <div className="font-mono-code text-lg font-semibold text-forest">
            Total: {formatPriceInr(confirmedBooking.totalPrice)}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-2 w-full rounded-full bg-forest text-cream py-3 px-6 text-sm font-semibold hover:opacity-90 cursor-pointer"
          >
            Done
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {errorMessage ? (
            <div
              role="alert"
              className="rounded-[12px] border border-forest/35 bg-cream-tint px-4 py-3 text-sm font-medium text-forest"
            >
              {errorMessage}
            </div>
          ) : null}

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="booking-tickets"
                className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
              >
                Tickets
              </label>
              <span className="font-mono-code text-xs text-forest/70">
                {event.seatsAvailable} left
              </span>
            </div>
            <input
              id="booking-tickets"
              type="number"
              min={1}
              max={Math.max(1, event.seatsAvailable)}
              step={1}
              required
              disabled={isSubmitting || event.seatsAvailable < 1}
              value={tickets}
              onChange={(e) => {
                const raw = Number(e.target.value);
                if (Number.isNaN(raw)) {
                  setTickets(1);
                } else {
                  setTickets(raw);
                }
              }}
              className="sabha-input"
            />
          </div>

          <div className="rounded-[12px] bg-cream-tint border border-forest/15 p-4 flex items-center justify-between">
            <span className="text-sm text-forest/80">Total price</span>
            <span className="font-mono-code text-lg font-semibold text-forest">
              {formatPriceInr(estimatedTotal)}
            </span>
          </div>

          <p className="text-xs text-forest/75 leading-relaxed m-0">
            Seats are secured only when you confirm your booking.
          </p>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border-2 border-forest text-forest text-sm font-semibold hover:bg-cream-tint cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? "Confirming..." : "Confirm booking"}
            </button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}
