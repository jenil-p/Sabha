"use client";

import type { EventDto } from "@/lib/types";

export interface EventCardProps {
  event: EventDto;
  onBook: (event: EventDto) => void;
  nowMs?: number;
}

export function EventCard({ event: _event }: EventCardProps) {
  return <article />;
}
