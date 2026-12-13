"use client";

import type { ReactNode } from "react";

export function RevealOnScroll({
  children,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div>{children}</div>;
}
