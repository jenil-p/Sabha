import type {
  CreateEventInput,
  EventDto,
} from "../repositories/eventRepository.js";

export async function createEvent(
  _input: CreateEventInput,
): Promise<EventDto> {
  throw new Error("Not implemented");
}
