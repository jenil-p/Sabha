"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { ApiError, addEventSeats } from "@/lib/api";
import type { EventDto } from "@/lib/types";

export interface AddSeatsDialogProps {
  event: EventDto | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onConflictOrNotFound: (
    status: number,
    code: string,
    message: string,
  ) => Promise<boolean>;
}

const MAX_SEATS = 100_000;

export function AddSeatsDialog({
  event,
  onClose,
  onSuccess,
  onConflictOrNotFound,
}: AddSeatsDialogProps) {
  const [seatsInput, setSeatsInput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setSeatsInput("");
    setErrorMessage(null);
    setIsSubmitting(false);
  }, [event?.id]);

  if (!event) {
    return null;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!event || isSubmitting) {
      return;
    }

    const trimmed = seatsInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setErrorMessage("Seats to add must be a whole number.");
      return;
    }
    const parsed = Number(trimmed);
    if (parsed < 1 || parsed > MAX_SEATS) {
      setErrorMessage("Seats to add must be between 1 and 100,000.");
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await addEventSeats(event.id, parsed);
      await onSuccess(`Added ${parsed} seats to ${event.name}.`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 404 || err.status === 409) {
          const stillOpen = await onConflictOrNotFound(
            err.status,
            err.code,
            err.message,
          );
          if (stillOpen) {
            setErrorMessage(err.message);
          }
        } else {
          setErrorMessage(err.message);
        }
      } else {
        setErrorMessage("Could not add seats. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={Boolean(event)}
      onClose={isSubmitting ? () => {} : onClose}
      titleId="add-seats-title"
    >
      <span className="font-mono-code text-[11px] uppercase tracking-wider text-forest/70 block mb-1">
        {event.eventCode}
      </span>
      <h2
        id="add-seats-title"
        className="font-display text-2xl sm:text-3xl text-forest leading-tight mb-2"
      >
        Add seats — {event.name}
      </h2>
      <p className="font-mono-code text-xs text-forest/75 mb-5">
        Current seats available: {event.seatsAvailable}
      </p>

      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[12px] border border-forest/35 bg-cream-tint px-4 py-3 text-sm font-medium text-forest"
          >
            {errorMessage}
          </div>
        ) : null}

        <div className="flex flex-col gap-2">
          <label
            htmlFor="admin-add-seats"
            className="font-mono-code text-xs uppercase tracking-wider text-forest/80"
          >
            Seats to add
          </label>
          <input
            id="admin-add-seats"
            type="text"
            inputMode="numeric"
            value={seatsInput}
            onChange={(e) => setSeatsInput(e.target.value)}
            placeholder="20"
            className="sabha-input"
          />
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
            {isSubmitting ? "Adding..." : "Confirm seats"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
