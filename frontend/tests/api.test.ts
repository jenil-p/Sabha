import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  bookEvent,
  cancelBooking,
  listEvents,
  listMyBookings,
  login,
  register,
  searchEvents,
  setTokenGetter,
  setUnauthorizedHandler,
} from "@/lib/api";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("API client", () => {
  let token: string | null = null;
  let onUnauthorized: ReturnType<typeof vi.fn<() => void>>;
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    token = null;
    onUnauthorized = vi.fn<() => void>();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    setTokenGetter(() => token);
    setUnauthorizedHandler(() => onUnauthorized());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    setTokenGetter(() => null);
    setUnauthorizedHandler(() => {});
  });

  it("attaches Bearer token when available and omits it when null", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        events: [],
        pagination: { page: 1, limit: 50, total: 0, totalPages: 0 },
      }),
    );

    await listEvents();

    const [firstUrl, firstInit] = fetchMock.mock.calls[0];
    expect(firstUrl).toBe("/api/events");
    const firstHeaders = new Headers(firstInit?.headers);
    expect(firstHeaders.get("Authorization")).toBeNull();

    token = "jwt-token-123";
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        events: [],
        pagination: { page: 2, limit: 10, total: 0, totalPages: 0 },
      }),
    );

    await listEvents({ page: 2, limit: 10 });

    const [secondUrl, secondInit] = fetchMock.mock.calls[1];
    expect(secondUrl).toBe("/api/events?page=2&limit=10");
    const secondHeaders = new Headers(secondInit?.headers);
    expect(secondHeaders.get("Authorization")).toBe("Bearer jwt-token-123");
  });

  it("shows invalid email or password on login 401 without calling unauthorized handler", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "INVALID_CREDENTIALS",
            message: "Invalid email or password",
            details: null,
          },
        },
        401,
      ),
    );

    await expect(
      login({ email: "user@example.com", password: "wrong-password" }),
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 401,
      message: "Invalid email or password",
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("normalizes fallback login 401 message to invalid email or password when message is generic", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Unauthorized", { status: 401 }));

    await expect(
      login({ email: "user@example.com", password: "wrong-password" }),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 401 &&
        err.message.toLowerCase() === "invalid email or password",
    );

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("triggers unauthorized handler on 401 from non-login endpoints", async () => {
    token = "expired-jwt";
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Token expired",
            details: null,
          },
        },
        401,
      ),
    );

    await expect(listMyBookings()).rejects.toMatchObject({
      status: 401,
      code: "UNAUTHORIZED",
      message: "Token expired",
    });

    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it("surfaces 409 conflict error details from register without signing out", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          error: {
            code: "CONFLICT",
            message: "Email is already registered",
            details: null,
          },
        },
        409,
      ),
    );

    await expect(
      register({
        name: "Asha Rao",
        email: "asha@example.com",
        password: "strong-password-1",
      }),
    ).rejects.toMatchObject({
      status: 409,
      code: "CONFLICT",
      message: "Email is already registered",
    });

    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("serializes event search query parameters and calls booking endpoints", async () => {
    token = "valid-jwt";
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse({
          events: [],
          pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            booking: {
              id: "b1",
              userId: "u1",
              eventId: "e1",
              tickets: 2,
              totalPrice: 2400,
              status: "confirmed",
              bookedAt: "2027-01-01T10:00:00.000Z",
              cancelledAt: null,
            },
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          booking: {
            id: "b1",
            userId: "u1",
            eventId: "e1",
            tickets: 2,
            totalPrice: 2400,
            status: "cancelled",
            bookedAt: "2027-01-01T10:00:00.000Z",
            cancelledAt: "2027-01-02T10:00:00.000Z",
          },
        }),
      );

    await searchEvents({
      name: "Ragas",
      category: "concert",
      minPrice: 500,
      maxPrice: 2500,
      page: 1,
      limit: 20,
    });

    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/events/search?name=Ragas&category=concert&minPrice=500&maxPrice=2500&page=1&limit=20",
    );

    const booked = await bookEvent("e1", 2);
    expect(booked.booking.id).toBe("b1");
    expect(fetchMock.mock.calls[1][0]).toBe("/api/events/e1/book");
    expect(fetchMock.mock.calls[1][1]?.method).toBe("POST");

    const cancelled = await cancelBooking("b1");
    expect(cancelled.booking.status).toBe("cancelled");
    expect(fetchMock.mock.calls[2][0]).toBe("/api/bookings/b1/cancel");
  });
});
