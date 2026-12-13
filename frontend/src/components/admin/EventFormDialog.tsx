"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { ApiError, createEvent, updateEvent } from "@/lib/api";
import { isoToIstDateAndTime, istDateAndTimeToIso } from "@/lib/dates";
import type { EventCategory, EventDto } from "@/lib/types";

export interface EventFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  initialEvent: EventDto | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onConflictOrNotFound: (
    status: number,
    code: string,
    message: string,
  ) => Promise<boolean>;
}

const MAX_PRICE = 1_000_000;
const MAX_SEATS = 100_000;

function formatApiErrorMessage(err: ApiError): string {
  if (Array.isArray(err.details) && err.details.length > 0) {
    const first = err.details[0] as { message?: unknown };
    if (typeof first?.message === "string" && first.message) {
      return `${err.message}: ${first.message}`;
    }
  }
  return err.message;
}

export function EventFormDialog({
  open,
  mode,
  initialEvent,
  onClose,
  onSuccess,
  onConflictOrNotFound,
}: EventFormDialogProps) {
  const [eventCode, setEventCode] = useState("");
  const [name, setName] = useState("");
  const [venue, setVenue] = useState("");
  const [category, setCategory] = useState<EventCategory>("concert");
  const [dateIst, setDateIst] = useState("");
  const [timeIst, setTimeIst] = useState("");
  const [ticketPrice, setTicketPrice] = useState("");
  const [seatsAvailable, setSeatsAvailable] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const initialIst =
    mode === "edit" && initialEvent
      ? isoToIstDateAndTime(initialEvent.startsAt)
      : { date: "", time: "" };

  useEffect(() => {
    if (!open) {
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(false);

    if (mode === "edit" && initialEvent) {
      const parts = isoToIstDateAndTime(initialEvent.startsAt);
      setEventCode(initialEvent.eventCode);
      setName(initialEvent.name);
      setVenue(initialEvent.venue);
      setCategory(initialEvent.category);
      setDateIst(parts.date);
      setTimeIst(parts.time);
      setTicketPrice(String(initialEvent.ticketPrice));
      setSeatsAvailable("");
    } else {
      setEventCode("");
      setName("");
      setVenue("");
      setCategory("concert");
      setDateIst("");
      setTimeIst("");
      setTicketPrice("");
      setSeatsAvailable("");
    }
  }, [open, mode, initialEvent]);

  if (!open) {
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const trimmedCode = eventCode.trim().toUpperCase();
    const trimmedName = name.trim();
    const trimmedVenue = venue.trim();
    const trimmedPrice = ticketPrice.trim();

    if (!trimmedCode || !trimmedName || !trimmedVenue) {
      setErrorMessage("Event code, name, and venue are required.");
      return;
    }

    if (!/^\d+$/.test(trimmedPrice)) {
      setErrorMessage("Ticket price must be a whole number.");
      return;
    }
    const parsedPrice = Number(trimmedPrice);
    if (parsedPrice < 0 || parsedPrice > MAX_PRICE) {
      setErrorMessage("Ticket price must be between 0 and 1,000,000.");
      return;
    }

    const startsAt =
      mode === "edit" &&
      initialEvent &&
      dateIst.trim() === initialIst.date &&
      timeIst.trim() === initialIst.time
        ? initialEvent.startsAt
        : istDateAndTimeToIso(dateIst, timeIst);

    if (!startsAt) {
      setErrorMessage("Enter a valid future IST date and time.");
      return;
    }

    let parsedSeats = 0;
    if (mode === "create") {
      const trimmedSeats = seatsAvailable.trim();
      if (!/^\d+$/.test(trimmedSeats)) {
        setErrorMessage("Initial seats must be a whole number.");
        return;
      }
      parsedSeats = Number(trimmedSeats);
      if (parsedSeats < 0 || parsedSeats > MAX_SEATS) {
        setErrorMessage("Initial seats must be between 0 and 100,000.");
        return;
      }
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      if (mode === "edit" && initialEvent) {
        await updateEvent(initialEvent.id, {
          eventCode: trimmedCode,
          name: trimmedName,
          venue: trimmedVenue,
          category,
          startsAt,
          ticketPrice: parsedPrice,
        });
        await onSuccess("Event updated.");
      } else {
        await createEvent({
          eventCode: trimmedCode,
          name: trimmedName,
          venue: trimmedVenue,
          category,
          startsAt,
          ticketPrice: parsedPrice,
          seatsAvailable: parsedSeats,
        });
        await onSuccess("Event created.");
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        const message = formatApiErrorMessage(err);
        if (mode === "edit" && (err.status === 404 || err.status === 409)) {
          const stillOpen = await onConflictOrNotFound(
            err.status,
            err.code,
            message,
          );
          if (stillOpen) {
            setErrorMessage(message);
          }
        } else {
          setErrorMessage(message);
        }
      } else {
        setErrorMessage("Could not save event. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={isSubmitting ? () => {} : onClose}
      titleId="admin-event-form-title"
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <span className="font-mono-code text-[11px] uppercase tracking-wider text-forest/70 block mb-1">
            {mode === "edit" ? "Update event" : "New event"}
          </span>
          <h2
            id="admin-event-form-title"
            className="font-display text-2xl sm:text-3xl text-forest leading-tight"
          >
            {mode === "edit" ? "Edit event" : "Create event"}
          </h2>
        </div>
        <button
          type="button"
          disabled={isSubmitting}
          onClick={onClose}
          className="px-3 py-1 rounded-full border border-forest/25 text-xs font-semibold text-forest hover:bg-cream-tint cursor-pointer shrink-0"
        >
          Close
        </button>
      </div>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[12px] border border-forest/35 bg-cream-tint px-4 py-3 text-sm font-medium text-forest"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="admin-event-code"
              className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
            >
              Event Code
            </label>
            <input
              id="admin-event-code"
              type="text"
              value={eventCode}
              onChange={(e) => setEventCode(e.target.value)}
              placeholder="MONSOON-27"
              className="sabha-input uppercase"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="admin-event-category"
              className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
            >
              Category
            </label>
            <div className="relative w-full">
              <select
                id="admin-event-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="sabha-select"
              >
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
                <option value="other">Other</option>
              </select>
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-forest"
              >
                <path
                  d="M6 9L12 15L18 9"
                  stroke="#015D47"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-event-name"
            className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
          >
            Event Name
          </label>
          <input
            id="admin-event-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Evening Sitar & Strings"
            className="sabha-input"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="admin-event-venue"
            className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
          >
            Venue
          </label>
          <input
            id="admin-event-venue"
            type="text"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
            placeholder="Indiranagar Pavilion, Bengaluru"
            className="sabha-input"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="admin-event-date"
              className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
            >
              Date (IST)
            </label>
            <input
              id="admin-event-date"
              type="date"
              value={dateIst}
              onChange={(e) => setDateIst(e.target.value)}
              className="sabha-input"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="admin-event-time"
              className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
            >
              Time (IST)
            </label>
            <input
              id="admin-event-time"
              type="time"
              value={timeIst}
              onChange={(e) => setTimeIst(e.target.value)}
              className="sabha-input"
            />
          </div>
        </div>

        <div
          className={`grid ${
            mode === "create" ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
          } gap-4`}
        >
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="admin-ticket-price"
              className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
            >
              Ticket Price (INR)
            </label>
            <input
              id="admin-ticket-price"
              type="text"
              inputMode="numeric"
              value={ticketPrice}
              onChange={(e) => setTicketPrice(e.target.value)}
              placeholder="1500"
              className="sabha-input"
            />
          </div>

          {mode === "create" ? (
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="admin-initial-seats"
                className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
              >
                Initial Seats
              </label>
              <input
                id="admin-initial-seats"
                type="text"
                inputMode="numeric"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                placeholder="50"
                className="sabha-input"
              />
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-5 py-2.5 rounded-full border-2 border-forest text-forest text-sm font-semibold hover:bg-cream-tint disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {isSubmitting
              ? "Saving..."
              : mode === "edit"
                ? "Save changes"
                : "Create event"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
