"use client";

import type { EventDto } from "@/lib/types";

export interface DeleteEventDialogProps {
  event: EventDto | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onConflictOrNotFound: (message: string) => Promise<void>;
}

export function DeleteEventDialog({ event }: DeleteEventDialogProps) {
  if (!event) {
    return null;
  }
  return <div />;
}
