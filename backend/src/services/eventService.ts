import { AppError } from "../middleware/errorHandler.js";
import {
  addEventSeats as incrementEventSeats,
  createEvent as insertEvent,
  DuplicateEventCodeError,
  EventNotFoundError,
  listUpcomingEvents as findUpcomingEvents,
  PastEventError,
  searchUpcomingEvents as findFilteredUpcomingEvents,
  updateEvent as modifyEvent,
  type CreateEventInput,
  type EventDto,
  type PaginatedEventsResult,
  type PaginationInput,
  type SearchEventsFilter,
  type UpdateEventInput,
} from "../repositories/eventRepository.js";

export async function listUpcomingEvents(
  pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  return findUpcomingEvents(pagination);
}

export async function searchUpcomingEvents(
  filters: SearchEventsFilter,
  pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  return findFilteredUpcomingEvents(filters, pagination);
}

function handleEventMutationError(error: unknown): never {
  if (error instanceof DuplicateEventCodeError) {
    throw new AppError(
      409,
      "EVENT_CODE_ALREADY_EXISTS",
      "Event code already exists",
    );
  }
  if (error instanceof EventNotFoundError) {
    throw new AppError(404, "EVENT_NOT_FOUND", "Event not found");
  }
  if (error instanceof PastEventError) {
    throw new AppError(409, "EVENT_IN_PAST", "Cannot modify a past event");
  }
  throw error;
}

export async function updateEvent(
  id: string,
  input: UpdateEventInput,
): Promise<EventDto> {
  try {
    return await modifyEvent(id, input);
  } catch (error) {
    return handleEventMutationError(error);
  }
}

export async function addEventSeats(
  id: string,
  seats: number,
): Promise<EventDto> {
  try {
    return await incrementEventSeats(id, seats);
  } catch (error) {
    return handleEventMutationError(error);
  }
}

export async function deleteEvent(_id: string): Promise<void> {
  throw new Error("Not implemented");
}

export async function createEvent(input: CreateEventInput): Promise<EventDto> {
  try {
    return await insertEvent(input);
  } catch (error) {
    if (error instanceof DuplicateEventCodeError) {
      throw new AppError(
        409,
        "EVENT_CODE_ALREADY_EXISTS",
        "Event code already exists",
      );
    }
    throw error;
  }
}
