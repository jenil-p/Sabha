"use client";

import { useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { ApiError, deleteEvent } from "@/lib/api";
import { formatIstDateTime } from "@/lib/dates";
import type { EventDto } from "@/lib/types";

export interface DeleteEventDialogProps {
  event: EventDto | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onConflictOrNotFound: (message: string) => Promise<void>;
}

export function DeleteEventDialog({
  event,
  onClose,
  onSuccess,
  onConflictOrNotFound,
}: DeleteEventDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setIsDeleting(false);
  }, [event?.id]);

  if (!event) {
    return null;
  }

  async function handleConfirmDelete() {
    if (!event || isDeleting) {
      return;
    }

    setIsDeleting(true);
    try {
      await deleteEvent(event.id);
      await onSuccess(`Deleted ${event.name}.`);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 409)) {
        await onConflictOrNotFound(err.message);
        onClose();
      } else if (err instanceof ApiError) {
        await onConflictOrNotFound(err.message);
        onClose();
      } else {
        await onConflictOrNotFound("Could not delete event. Please try again.");
        onClose();
      }
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <ModalDialog
      open={Boolean(event)}
      onClose={isDeleting ? () => {} : onClose}
      titleId="delete-event-title"
    >
      <span className="font-mono-code text-[11px] uppercase tracking-wider text-forest/70 block mb-1">
        {event.eventCode}
      </span>
      <h2
        id="delete-event-title"
        className="font-display text-2xl sm:text-3xl text-forest leading-tight mb-2"
      >
        Delete {event.name}?
      </h2>
      <p className="font-mono-code text-xs text-forest/75 mb-4">
        {formatIstDateTime(event.startsAt)}
      </p>

      <p className="text-sm text-forest/85 leading-relaxed mb-6 m-0">
        Bookings for an upcoming event will be cancelled and seats returned to
        the event. Deleted event codes stay reserved.
      </p>

      <div className="flex justify-end gap-3">
        <button
          type="button"
          disabled={isDeleting}
          onClick={onClose}
          className="px-5 py-2.5 rounded-full border-2 border-forest text-forest text-sm font-semibold hover:bg-cream-tint disabled:opacity-50 cursor-pointer"
        >
          Keep event
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={() => void handleConfirmDelete()}
          className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isDeleting ? "Deleting..." : "Delete event"}
        </button>
      </div>
    </ModalDialog>
  );
}
