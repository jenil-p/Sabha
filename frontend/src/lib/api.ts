import type {
  ApiErrorEnvelope,
  AuthResponse,
  BookingDto,
  BookingsListResponse,
  CreateEventPayload,
  EventDto,
  EventSearchParams,
  EventsListResponse,
  UpdateEventPayload,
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

let getToken: () => string | null = () => null;
let handleUnauthorized: () => void = () => {};

export function setTokenGetter(getter: () => string | null): void {
  getToken = getter;
}

export function setUnauthorizedHandler(handler: () => void): void {
  handleUnauthorized = handler;
}

function buildQuery(params?: object): string {
  if (!params) {
    return "";
  }
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(
    params as Record<string, unknown>,
  )) {
    if (value === undefined || value === null || value === "") {
      continue;
    }
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

function isErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }
  const err = (value as { error?: unknown }).error;
  return (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  );
}

interface RequestOptions extends RequestInit {
  skipUnauthorizedHandler?: boolean;
}

async function request<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { skipUnauthorizedHandler = false, headers: initHeaders, ...rest } =
    options;
  const headers = new Headers(initHeaders);

  if (rest.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }

  const token = getToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(path, {
    ...rest,
    headers,
  });

  const rawText = await res.text();
  let parsed: unknown = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const isLoginEndpoint = path === "/api/auth/login";
    if (res.status === 401 && !isLoginEndpoint && !skipUnauthorizedHandler) {
      handleUnauthorized();
    }

    if (isErrorEnvelope(parsed)) {
      throw new ApiError(
        res.status,
        parsed.error.code || "API_ERROR",
        parsed.error.message,
        parsed.error.details ?? null,
      );
    }

    const fallbackMessage =
      isLoginEndpoint && res.status === 401
        ? "Invalid email or password"
        : `Request failed with status ${res.status}`;

    throw new ApiError(res.status, "API_ERROR", fallbackMessage, null);
  }

  return parsed as T;
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
    skipUnauthorizedHandler: true,
  });
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
    skipUnauthorizedHandler: true,
  });
}

export async function listEvents(params?: {
  page?: number;
  limit?: number;
}): Promise<EventsListResponse> {
  return request<EventsListResponse>(`/api/events${buildQuery(params)}`);
}

export async function searchEvents(
  params: EventSearchParams,
): Promise<EventsListResponse> {
  return request<EventsListResponse>(
    `/api/events/search${buildQuery(params)}`,
  );
}

export async function bookEvent(
  eventId: string,
  tickets: number,
): Promise<{ booking: BookingDto }> {
  return request<{ booking: BookingDto }>(
    `/api/events/${encodeURIComponent(eventId)}/book`,
    {
      method: "POST",
      body: JSON.stringify({ tickets }),
    },
  );
}

export async function listMyBookings(params?: {
  page?: number;
  limit?: number;
}): Promise<BookingsListResponse> {
  return request<BookingsListResponse>(`/api/bookings/me${buildQuery(params)}`);
}

export async function cancelBooking(
  bookingId: string,
): Promise<{ booking: BookingDto }> {
  return request<{ booking: BookingDto }>(
    `/api/bookings/${encodeURIComponent(bookingId)}/cancel`,
    {
      method: "POST",
    },
  );
}

export async function createEvent(
  input: CreateEventPayload,
): Promise<{ event: EventDto }> {
  return request<{ event: EventDto }>("/api/events", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateEvent(
  eventId: string,
  input: UpdateEventPayload,
): Promise<{ event: EventDto }> {
  return request<{ event: EventDto }>(
    `/api/events/${encodeURIComponent(eventId)}`,
    {
      method: "PUT",
      body: JSON.stringify(input),
    },
  );
}

export async function addEventSeats(
  eventId: string,
  seats: number,
): Promise<{ event: EventDto }> {
  return request<{ event: EventDto }>(
    `/api/events/${encodeURIComponent(eventId)}/add-seats`,
    {
      method: "POST",
      body: JSON.stringify({ seats }),
    },
  );
}

export async function deleteEvent(eventId: string): Promise<void> {
  await request<unknown>(`/api/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
  });
}
