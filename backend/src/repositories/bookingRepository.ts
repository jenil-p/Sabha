export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: "confirmed" | "cancelled";
  bookedAt: Date;
  cancelledAt: Date | null;
}

export class InsufficientSeatsError extends Error {
  constructor() {
    super("Not enough seats available");
  }
}

export async function createBooking(
  _userId: string,
  _eventId: string,
  _tickets: number,
): Promise<BookingDto> {
  throw new Error("Not implemented");
}
