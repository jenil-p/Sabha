"use client";

import type { EventDto } from "@/lib/types";

export interface EventFormDialogProps {
  open: boolean;
  mode: "create" | "edit";
  initialEvent: EventDto | null;
  onClose: () => void;
  onSuccess: (message: string) => Promise<void>;
  onConflictOrNotFound: (status: number, code: string, message: string) => Promise<boolean>;
}

export function EventFormDialog({ open }: EventFormDialogProps) {
  if (!open) {
    return null;
  }
  return <div />;
}
