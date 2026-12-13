import type {
  AuthResponse,
  BookingDto,
  BookingsListResponse,
  EventSearchParams,
  EventsListResponse,
} from "./types";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    details: unknown = null,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function setTokenGetter(_getter: () => string | null): void {}

export function setUnauthorizedHandler(_handler: () => void): void {}

export async function register(_input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  throw new Error("Not implemented");
}

export async function login(_input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  throw new Error("Not implemented");
}

export async function listEvents(_params?: {
  page?: number;
  limit?: number;
}): Promise<EventsListResponse> {
  throw new Error("Not implemented");
}

export async function searchEvents(
  _params: EventSearchParams,
): Promise<EventsListResponse> {
  throw new Error("Not implemented");
}

export async function bookEvent(
  _eventId: string,
  _tickets: number,
): Promise<{ booking: BookingDto }> {
  throw new Error("Not implemented");
}

export async function listMyBookings(_params?: {
  page?: number;
  limit?: number;
}): Promise<BookingsListResponse> {
  throw new Error("Not implemented");
}

export async function cancelBooking(
  _bookingId: string,
): Promise<{ booking: BookingDto }> {
  throw new Error("Not implemented");
}
