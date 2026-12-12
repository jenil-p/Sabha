import { AppError } from "../middleware/errorHandler.js";
import {
  createEvent as insertEvent,
  DuplicateEventCodeError,
  listUpcomingEvents as findUpcomingEvents,
  type CreateEventInput,
  type EventDto,
  type PaginatedEventsResult,
  type PaginationInput,
  type SearchEventsFilter,
} from "../repositories/eventRepository.js";

export async function listUpcomingEvents(
  pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
  return findUpcomingEvents(pagination);
}

export async function searchUpcomingEvents(
  _filters: SearchEventsFilter,
  _pagination: PaginationInput,
): Promise<PaginatedEventsResult> {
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
