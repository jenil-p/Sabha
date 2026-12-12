import { AppError } from "../middleware/errorHandler.js";
import {
  createBooking,
  InsufficientSeatsError,
  listBookingsByUser,
  type BookingDto,
  type PaginatedBookingsResult,
} from "../repositories/bookingRepository.js";

export async function listMyBookings(
  userId: string,
  page: number,
  limit: number,
): Promise<PaginatedBookingsResult> {
  return listBookingsByUser(userId, page, limit);
}

export async function cancelBooking(
  _bookingId: string,
  _userId: string,
): Promise<BookingDto> {
  throw new Error("Not implemented");
}
import {
  EventNotFoundError,
  PastEventError,
} from "../repositories/eventRepository.js";

export async function bookEvent(
  userId: string,
  eventId: string,
  tickets: number,
): Promise<BookingDto> {
  try {
    return await createBooking(userId, eventId, tickets);
  } catch (error) {
    if (error instanceof EventNotFoundError) {
      throw new AppError(404, "EVENT_NOT_FOUND", "Event not found");
    }
    if (error instanceof PastEventError) {
      throw new AppError(
        409,
        "EVENT_IN_PAST",
        "Cannot book tickets for a past event",
      );
    }
    if (error instanceof InsufficientSeatsError) {
      throw new AppError(
        409,
        "INSUFFICIENT_SEATS",
        "Not enough seats available",
      );
    }
    throw error;
  }
}
