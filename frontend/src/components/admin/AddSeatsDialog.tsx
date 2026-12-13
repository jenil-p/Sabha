"use client";

import type { EventDto } from "@/lib/types";

export interface AddSeatsDialogProps {
  event: EventDto | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onConflictOrNotFound: (status: number, code: string, message: string) => Promise<boolean>;
}

export function AddSeatsDialog({ event }: AddSeatsDialogProps) {
  if (!event) {
    return null;
  }
  return <div />;
}
