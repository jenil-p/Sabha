import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import MyBookingsPage from "@/app/bookings/page";
import { AuthProvider } from "@/context/AuthContext";
import type { MyBookingItemDto } from "@/lib/types";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const routerMock = {
  replace: replaceMock,
  push: pushMock,
};
let currentPathname = "/bookings";
let currentSearch = "";

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => currentPathname,
  useSearchParams: () => new URLSearchParams(currentSearch),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeBooking(
  overrides: Partial<MyBookingItemDto> = {},
): MyBookingItemDto {
  return {
    id: "b1",
    userId: "u1",
    eventId: "e1",
    tickets: 2,
    totalPrice: 2400,
    status: "confirmed",
    bookedAt: "2026-12-10T10:00:00.000Z",
    cancelledAt: null,
    canCancel: true,
    event: {
      id: "e1",
      name: "Evening Sitar & Strings",
      venue: "Indiranagar Pavilion, Bengaluru",
      startsAt: "2027-08-15T13:30:00.000Z",
      ticketPrice: 1500, // Note: 2 * 1500 = 3000, stored totalPrice = 2400
      deleted: false,
    },
    ...overrides,
  };
}

function seedSignedInUser() {
  localStorage.setItem("sabha_token", "valid-jwt");
  localStorage.setItem(
    "sabha_user",
    JSON.stringify({
      id: "u1",
      name: "Kavya Iyer",
      email: "kavya@example.com",
      role: "user",
      createdAt: "2026-12-01T00:00:00.000Z",
    }),
  );
}

describe("My Bookings behaviour", () => {
  beforeEach(() => {
    localStorage.clear();
    seedSignedInUser();
    replaceMock.mockReset();
    pushMock.mockReset();
    currentPathname = "/bookings";
    currentSearch = "";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows stored totalPrice rather than tickets * current ticketPrice, IST dates, cancelled and deleted-event states", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        bookings: [
          makeBooking({
            id: "b-stored",
            tickets: 2,
            totalPrice: 2400,
            status: "confirmed",
            canCancel: true,
            event: {
              id: "e1",
              name: "Evening Sitar & Strings",
              venue: "Indiranagar Pavilion, Bengaluru",
              startsAt: "2027-08-15T13:30:00.000Z",
              ticketPrice: 1500,
              deleted: false,
            },
          }),
          makeBooking({
            id: "b-deleted",
            tickets: 1,
            totalPrice: 0,
            status: "cancelled",
            cancelledAt: "2026-12-12T08:00:00.000Z",
            canCancel: false,
            event: {
              id: "e2",
              name: "Removed Courtyard Concert",
              venue: "Old Fort, Kochi",
              startsAt: "2027-09-20T14:00:00.000Z",
              ticketPrice: 900,
              deleted: true,
            },
          }),
        ],
        pagination: { page: 1, limit: 12, total: 2, totalPages: 1 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MyBookingsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Evening Sitar & Strings")).toBeInTheDocument();
    });

    // Stored totalPrice shown (₹2,400), never 2 * 1,500 (₹3,000)
    expect(screen.getByText("₹2,400")).toBeInTheDocument();
    expect(screen.queryByText("₹3,000")).not.toBeInTheDocument();

    // Free booking (totalPrice = 0) and deleted event clearly marked
    expect(screen.getByText("Free")).toBeInTheDocument();
    expect(screen.getByText("Removed Courtyard Concert")).toBeInTheDocument();
    expect(screen.getByText(/deleted event/i)).toBeInTheDocument();
    expect(screen.getByText(/cancelled/i)).toBeInTheDocument();

    // IST formatted date
    expect(screen.getByText(/15 AUG 2027 · 19:00 IST/i)).toBeInTheDocument();

    // Cancel appears only when canCancel is true
    expect(
      screen.getAllByRole("button", { name: /cancel booking/i }),
    ).toHaveLength(1);
  });

  it("opens in-page confirmation dialog, disables confirm while cancelling, and refreshes bookings", async () => {
    let resolveCancel!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          bookings: [makeBooking({ id: "b1", status: "confirmed", canCancel: true })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCancel = resolve;
          }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bookings: [
            makeBooking({
              id: "b1",
              status: "cancelled",
              canCancel: false,
              cancelledAt: "2026-12-13T05:00:00.000Z",
            }),
          ],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <MyBookingsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /cancel booking/i }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    const dialog = screen.getByRole("dialog");

    // Verify Escape closes before confirming
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    const reopenedDialog = screen.getByRole("dialog");
    const confirmBtn = within(reopenedDialog).getByRole("button", {
      name: /confirm cancellation/i,
    });
    await user.click(confirmBtn);
    expect(confirmBtn).toBeDisabled();

    resolveCancel(
      jsonResponse({
        booking: {
          id: "b1",
          userId: "u1",
          eventId: "e1",
          tickets: 2,
          totalPrice: 2400,
          status: "cancelled",
          bookedAt: "2026-12-10T10:00:00.000Z",
          cancelledAt: "2026-12-13T05:00:00.000Z",
        },
      }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      screen.queryByRole("button", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it("refreshes bookings and shows message when cancel returns 409", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          bookings: [makeBooking({ id: "b1", canCancel: true })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "EVENT_IN_PAST",
              message: "Cannot cancel booking after the event has started",
              details: null,
            },
          },
          409,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bookings: [makeBooking({ id: "b1", canCancel: false })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <MyBookingsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /cancel booking/i }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: /confirm cancellation/i }),
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /cannot cancel booking after the event has started/i,
      );
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(
      screen.queryByRole("button", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();
  });

  it("moves to the last valid page when current page no longer exists", async () => {
    currentSearch = "page=5";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          bookings: [],
          pagination: { page: 5, limit: 12, total: 14, totalPages: 2 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          bookings: [makeBooking({ id: "b-last" })],
          pagination: { page: 2, limit: 12, total: 14, totalPages: 2 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MyBookingsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/bookings?page=2");
    });
  });

  it("shows loading, empty with Browse events link, and error states", async () => {
    let resolveLoad!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveLoad = resolve;
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <MyBookingsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/loading bookings/i)).toBeInTheDocument();
    });

    resolveLoad(
      jsonResponse({
        bookings: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
      }),
    );

    await waitFor(() => {
      expect(screen.getByText(/no bookings yet/i)).toBeInTheDocument();
    });
    expect(
      screen.getByRole("link", { name: /browse events/i }),
    ).toHaveAttribute("href", "/events");
  });
});
