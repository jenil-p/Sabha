import { AppError } from "../middleware/errorHandler.js";
import {
  createEvent as insertEvent,
  DuplicateEventCodeError,
  listUpcomingEvents as findUpcomingEvents,
  searchUpcomingEvents as findFilteredUpcomingEvents,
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

export async function updateEvent(
  _id: string,
  _input: UpdateEventInput,
): Promise<EventDto> {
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
