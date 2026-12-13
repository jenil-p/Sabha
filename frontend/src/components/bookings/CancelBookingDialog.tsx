"use client";

import { useEffect, useState } from "react";
import { ModalDialog } from "@/components/ModalDialog";
import { ApiError, cancelBooking } from "@/lib/api";
import { formatIstDateTime, formatPriceInr } from "@/lib/dates";
import type { MyBookingItemDto } from "@/lib/types";

export interface CancelBookingDialogProps {
  booking: MyBookingItemDto | null;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  onConflict: (message: string) => Promise<void>;
}

export function CancelBookingDialog({
  booking,
  onClose,
  onSuccess,
  onConflict,
}: CancelBookingDialogProps) {
  const [isCancelling, setIsCancelling] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setIsCancelling(false);
    setErrorMessage(null);
  }, [booking?.id]);

  if (!booking) {
    return null;
  }

  async function handleConfirm() {
    if (!booking || isCancelling) {
      return;
    }

    setIsCancelling(true);
    setErrorMessage(null);

    try {
      await cancelBooking(booking.id);
      await onSuccess();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) {
        await onConflict(err.message);
        onClose();
      } else if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Could not cancel booking. Please try again.");
      }
    } finally {
      setIsCancelling(false);
    }
  }

  return (
    <ModalDialog
      open={Boolean(booking)}
      onClose={isCancelling ? () => {} : onClose}
      titleId="cancel-booking-title"
    >
      <span className="font-mono-code text-[11px] uppercase tracking-wider text-forest/70 block mb-1">
        Cancel reservation
      </span>
      <h2
        id="cancel-booking-title"
        className="font-display text-2xl sm:text-3xl text-forest leading-tight mb-3"
      >
        {booking.event.name}
      </h2>
      <p className="text-sm text-forest/80 mb-4 m-0">
        {formatIstDateTime(booking.event.startsAt)} · {booking.tickets}{" "}
        {booking.tickets === 1 ? "ticket" : "tickets"} ·{" "}
        {formatPriceInr(booking.totalPrice)}
      </p>

      {errorMessage ? (
        <div
          role="alert"
          className="mb-4 rounded-[12px] border border-forest/35 bg-cream-tint px-4 py-3 text-sm font-medium text-forest"
        >
          {errorMessage}
        </div>
      ) : null}

      <p className="text-sm text-forest/75 leading-relaxed mb-6 m-0">
        Cancelling releases your seats immediately and cannot be undone.
      </p>

      <div className="flex justify-end gap-3">
        <button
          type="button"
          disabled={isCancelling}
          onClick={onClose}
          className="px-5 py-2.5 rounded-full border-2 border-forest text-forest text-sm font-semibold hover:bg-cream-tint disabled:opacity-50 cursor-pointer"
        >
          Keep booking
        </button>
        <button
          type="button"
          disabled={isCancelling}
          onClick={() => void handleConfirm()}
          className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {isCancelling ? "Cancelling..." : "Confirm cancellation"}
        </button>
      </div>
    </ModalDialog>
  );
}
