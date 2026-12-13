"use client";

import type { ReactNode } from "react";

export interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  titleId: string;
  children: ReactNode;
}

export function ModalDialog({
  open,
  children,
}: ModalDialogProps) {
  if (!open) {
    return null;
  }
  return <div>{children}</div>;
}
