export type UserRole = "user" | "admin";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface AuthResponse {
  user: PublicUser;
  token: string;
}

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
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginationDto {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EventsListResponse {
  events: EventDto[];
  pagination: PaginationDto;
}

export interface EventSearchParams {
  name?: string;
  venue?: string;
  category?: EventCategory | "";
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
  page?: number;
  limit?: number;
}

export type BookingStatus = "confirmed" | "cancelled";

export interface BookingDto {
  id: string;
  userId: string;
  eventId: string;
  tickets: number;
  totalPrice: number;
  status: BookingStatus;
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingEventSummary {
  id: string;
  name: string;
  venue: string;
  startsAt: string;
  ticketPrice: number;
  deleted: boolean;
}

export interface MyBookingItemDto extends BookingDto {
  canCancel: boolean;
  event: BookingEventSummary;
}

export interface BookingsListResponse {
  bookings: MyBookingItemDto[];
  pagination: PaginationDto;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    details: unknown;
  };
}

export interface CreateEventPayload {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  startsAt: string;
  ticketPrice: number;
  seatsAvailable: number;
}

export type UpdateEventPayload = Omit<CreateEventPayload, "seatsAvailable">;
