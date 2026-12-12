import type { BookingDto } from "../repositories/bookingRepository.js";

export async function bookEvent(
  _userId: string,
  _eventId: string,
  _tickets: number,
): Promise<BookingDto> {
  throw new Error("Not implemented");
}
