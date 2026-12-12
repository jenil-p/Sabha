import { AppError } from "../middleware/errorHandler.js";
import {
  BookingAlreadyCancelledError,
  BookingNotFoundError,
  cancelBooking as cancelUserBooking,
  createBooking,
  ForbiddenBookingAccessError,
  InsufficientSeatsError,
  listBookingsByUser,
  type BookingDto,
  type PaginatedBookingsResult,
} from "../repositories/bookingRepository.js";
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

export async function listMyBookings(
  userId: string,
  page: number,
  limit: number,
): Promise<PaginatedBookingsResult> {
  return listBookingsByUser(userId, page, limit);
}

export async function cancelBooking(
  bookingId: string,
  userId: string,
): Promise<BookingDto> {
  try {
    return await cancelUserBooking(bookingId, userId);
  } catch (error) {
    if (error instanceof BookingNotFoundError) {
      throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found");
    }
    if (error instanceof ForbiddenBookingAccessError) {
      throw new AppError(
        403,
        "FORBIDDEN",
        "You do not have permission to cancel this booking",
      );
    }
    if (error instanceof BookingAlreadyCancelledError) {
      throw new AppError(
        409,
        "BOOKING_ALREADY_CANCELLED",
        "Booking is already cancelled",
      );
    }
    if (error instanceof PastEventError) {
      throw new AppError(
        409,
        "EVENT_IN_PAST",
        "Cannot cancel booking after the event has started",
      );
    }
    throw error;
  }
}
