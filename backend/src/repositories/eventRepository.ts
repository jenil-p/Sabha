export type EventCategory =
  | "concert"
  | "conference"
  | "sports"
  | "theatre"
  | "other";

export interface EventDto {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateEventInput {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export class DuplicateEventCodeError extends Error {
  constructor() {
    super("Event code already exists");
  }
}

export async function createEvent(
  _input: CreateEventInput,
): Promise<EventDto> {
  throw new Error("Not implemented");
}
