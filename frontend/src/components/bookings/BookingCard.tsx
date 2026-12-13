"use client";

import type { MyBookingItemDto } from "@/lib/types";

export interface BookingCardProps {
  booking: MyBookingItemDto;
  onRequestCancel: (booking: MyBookingItemDto) => void;
}

export function BookingCard({ booking: _booking }: BookingCardProps) {
  return <article />;
}
