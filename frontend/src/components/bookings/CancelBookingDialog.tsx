"use client";

import type { MyBookingItemDto } from "@/lib/types";

export interface CancelBookingDialogProps {
  booking: MyBookingItemDto | null;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  onConflict: (message: string) => Promise<void>;
}

export function CancelBookingDialog({ booking }: CancelBookingDialogProps) {
  if (!booking) {
    return null;
  }
  return <div />;
}
