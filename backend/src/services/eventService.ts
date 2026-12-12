import { AppError } from "../middleware/errorHandler.js";
import {
  createEvent as insertEvent,
  DuplicateEventCodeError,
  type CreateEventInput,
  type EventDto,
} from "../repositories/eventRepository.js";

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
