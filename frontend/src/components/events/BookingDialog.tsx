"use client";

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

export function BookingDialog({ event }: BookingDialogProps) {
  if (!event) {
    return null;
  }
  return <div />;
}
