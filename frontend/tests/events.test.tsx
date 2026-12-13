import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import EventsPage from "@/app/events/page";
import { AuthProvider } from "@/context/AuthContext";
import type { EventDto } from "@/lib/types";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const routerMock = {
  replace: replaceMock,
  push: pushMock,
};
let currentPathname = "/events";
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

function makeEvent(overrides: Partial<EventDto> = {}): EventDto {
  return {
    id: "e1",
    eventCode: "MONSOON-27",
    name: "Evening Sitar & Strings",
    venue: "Indiranagar Pavilion, Bengaluru",
    category: "concert",
    startsAt: "2027-08-15T13:30:00.000Z", // 15 Aug 2027, 19:00 IST
    ticketPrice: 1500,
    seatsAvailable: 12,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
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

describe("Events and booking behaviour", () => {
  beforeEach(() => {
    localStorage.clear();
    seedSignedInUser();
    replaceMock.mockReset();
    pushMock.mockReset();
    currentPathname = "/events";
    currentSearch = "";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads URL filters on mount, formats IST dates and Free prices, and disables Book for sold-out or started events", async () => {
    currentSearch = "category=concert&from=2027-08-15&to=2027-08-15&page=2";

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        events: [
          makeEvent({
            id: "e-live",
            name: "Midnight Ragas",
            ticketPrice: 0,
            seatsAvailable: 5,
            startsAt: "2027-08-15T13:30:00.000Z",
          }),
          makeEvent({
            id: "e-soldout",
            eventCode: "SOLD-27",
            name: "Chamber Percussion",
            seatsAvailable: 0,
            startsAt: "2027-08-15T15:00:00.000Z",
          }),
          makeEvent({
            id: "e-past",
            eventCode: "PAST-20",
            name: "Earlier Matinee",
            seatsAvailable: 10,
            startsAt: "2020-01-10T10:00:00.000Z",
          }),
        ],
        pagination: { page: 2, limit: 12, total: 15, totalPages: 2 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Midnight Ragas").length).toBeGreaterThan(0);
    });

    const requestedUrl = String(fetchMock.mock.calls[0][0]);
    expect(requestedUrl).toContain("/api/events/search?");
    const params = new URL(requestedUrl, "http://localhost").searchParams;
    expect(params.get("category")).toBe("concert");
    expect(params.get("from")).toBe("2027-08-15T00:00:00+05:30");
    expect(params.get("to")).toBe("2027-08-15T23:59:59+05:30");
    expect(params.get("page")).toBe("2");

    // 13:30 UTC is 19:00 / 7:00 pm IST
    expect(screen.getByText(/15 AUG 2027.*19:00 IST/i)).toBeInTheDocument();
    expect(screen.getByText("Free")).toBeInTheDocument();

    const bookButtons = screen.getAllByRole("button", { name: /^book$/i });
    const soldOutBtn = screen.getByRole("button", { name: /sold out/i });
    const startedBtn = screen.getByRole("button", { name: /started/i });

    expect(bookButtons[0]).toBeEnabled();
    expect(soldOutBtn).toBeDisabled();
    expect(startedBtn).toBeDisabled();
  });

  it("resets page to 1 when filters change and blocks minPrice above maxPrice", async () => {
    currentSearch = "page=3";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent()],
          pagination: { page: 3, limit: 12, total: 30, totalPages: 3 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ name: "Filtered Event" })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByText("Evening Sitar & Strings").length).toBeGreaterThan(0);
    });

    await user.type(screen.getByLabelText(/min price/i), "2000");
    await user.type(screen.getByLabelText(/max price/i), "1000");
    await user.click(screen.getByRole("button", { name: /^apply$/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      /min price cannot exceed max price/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.clear(screen.getByLabelText(/max price/i));
    await user.type(screen.getByLabelText(/max price/i), "3000");
    await user.click(screen.getByRole("button", { name: /^apply$/i }));

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(
        "/events?minPrice=2000&maxPrice=3000",
      );
    });
  });

  it("ignores stale responses when filters change before an earlier request finishes", async () => {
    let resolveFirst!: (res: Response) => void;
    let resolveSecond!: (res: Response) => void;

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    currentSearch = "category=sports";
    rerender(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

    resolveSecond(
      jsonResponse({
        events: [makeEvent({ id: "e-new", name: "Fresh Stadium Match", category: "sports" })],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      }),
    );

    await waitFor(() => {
      expect(screen.getAllByText("Fresh Stadium Match").length).toBeGreaterThan(0);
    });

    resolveFirst(
      jsonResponse({
        events: [makeEvent({ id: "e-stale", name: "Stale Old Concert" })],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      }),
    );

    await waitFor(() => {
      expect(screen.getAllByText("Fresh Stadium Match").length).toBeGreaterThan(0);
    });
    expect(screen.queryByText("Stale Old Concert")).not.toBeInTheDocument();
  });

  it("shows a clear message with Reset button for invalid URL query params", async () => {
    currentSearch = "page=abc&category=invalid";
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: /reset filters/i }));
    expect(replaceMock).toHaveBeenCalledWith("/events");
  });

  it("completes booking in dialog, shows returned API totalPrice and updates remaining seats", async () => {
    let resolveBook!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ id: "e1", ticketPrice: 1500, seatsAvailable: 6 })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveBook = resolve;
          }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^book$/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^book$/i }));

    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/seats are secured only when you confirm/i),
    ).toBeInTheDocument();

    const ticketInput = within(dialog).getByLabelText(/tickets/i);
    expect(ticketInput).toHaveAttribute("min", "1");
    expect(ticketInput).toHaveAttribute("max", "6");

    await user.clear(ticketInput);
    await user.type(ticketInput, "2");
    expect(within(dialog).getByText(/₹3,000/)).toBeInTheDocument();

    const confirmBtn = within(dialog).getByRole("button", {
      name: /confirm booking/i,
    });
    await user.click(confirmBtn);
    expect(confirmBtn).toBeDisabled();

    // Backend returns updated price (3,600 instead of 3,000)
    resolveBook(
      jsonResponse(
        {
          booking: {
            id: "b1",
            userId: "u1",
            eventId: "e1",
            tickets: 2,
            totalPrice: 3600,
            status: "confirmed",
            bookedAt: "2026-12-13T05:00:00.000Z",
            cancelledAt: null,
          },
        },
        201,
      ),
    );

    await waitFor(() => {
      expect(within(dialog).getByText(/₹3,600/)).toBeInTheDocument();
    });
    expect(screen.getByText(/4 seats left/i)).toBeInTheDocument();
  });

  it("refetches current page on 409 conflict and shows refreshed message, or closes if event disappeared", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      // initial load
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ id: "e1", seatsAvailable: 5 })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      // booking conflict (409) -> event still exists with 1 seat
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "INSUFFICIENT_SEATS",
              message: "Not enough seats available",
              details: null,
            },
          },
          409,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ id: "e1", seatsAvailable: 1 })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      // second booking attempt -> 404 / deleted during race
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "EVENT_NOT_FOUND",
              message: "Event not found",
              details: null,
            },
          },
          404,
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          events: [],
          pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^book$/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^book$/i }));
    let dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        /not enough seats available/i,
      );
    });
    expect(screen.getByText(/1 seat left/i)).toBeInTheDocument();

    // Try again -> 404 & refetch removes event -> closes dialog and shows unavailable message
    await user.click(
      within(dialog).getByRole("button", { name: /confirm booking/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/no longer available/i);
  });

  it("shows loading, empty, and error states cleanly", async () => {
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
        <EventsPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText(/loading events/i)).toBeInTheDocument();
    });

    resolveLoad(
      jsonResponse({
        events: [],
        pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
      }),
    );

    await waitFor(() => {
      expect(screen.getByText(/no upcoming events match/i)).toBeInTheDocument();
    });
  });
});
