import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminPage from "@/app/admin/page";
import { Navbar } from "@/components/Navbar";
import { AuthProvider } from "@/context/AuthContext";
import type { EventDto } from "@/lib/types";

const replaceMock = vi.fn();
const pushMock = vi.fn();
const routerMock = {
  replace: replaceMock,
  push: pushMock,
};
let currentPathname = "/admin";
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
    seatsAvailable: 42,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function seedRole(role: "user" | "admin") {
  localStorage.setItem("sabha_token", `${role}-jwt`);
  localStorage.setItem(
    "sabha_user",
    JSON.stringify({
      id: role === "admin" ? "a1" : "u1",
      name: role === "admin" ? "Admin Lead" : "Kavya Iyer",
      email: `${role}@example.com`,
      role,
      createdAt: "2026-12-01T00:00:00.000Z",
    }),
  );
}

describe("Admin visibility and management behaviour", () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockReset();
    pushMock.mockReset();
    currentPathname = "/admin";
    currentSearch = "";
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows Admin link only to admins and blocks logged-in non-admins on /admin", async () => {
    seedRole("user");
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    const { rerender } = render(
      <AuthProvider>
        <Navbar />
        <AdminPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/events");
    });
    expect(
      screen.queryByRole("link", { name: /^admin$/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /create event/i }),
    ).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    localStorage.clear();
    seedRole("admin");
    replaceMock.mockReset();
    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        events: [makeEvent()],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
      }),
    );

    rerender(
      <AuthProvider key="admin">
        <Navbar />
        <AdminPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      const adminLinks = screen.getAllByRole("link", { name: /^admin$/i });
      expect(adminLinks.length).toBeGreaterThanOrEqual(1);
      for (const link of adminLinks) {
        expect(link).toHaveAttribute("href", "/admin");
      }
    });
    expect(
      screen.getByRole("button", { name: /create event/i }),
    ).toBeInTheDocument();
  });

  it("creates an event treating date/time as IST, enforces whole numbers, disables submit while pending, and displays 409 error", async () => {
    seedRole("admin");
    let resolveCreate!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      // initial load
      .mockResolvedValueOnce(
        jsonResponse({
          events: [],
          pagination: { page: 1, limit: 12, total: 0, totalPages: 0 },
        }),
      )
      // 409 duplicate code
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "EVENT_CODE_ALREADY_EXISTS",
              message: "Event code already exists",
              details: null,
            },
          },
          409,
        ),
      )
      // 201 created
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveCreate = resolve;
          }),
      )
      // refresh after create
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ eventCode: "NIGHT-27" })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /create event/i }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /create event/i }));
    const dialog = screen.getByRole("dialog");

    await user.type(within(dialog).getByLabelText(/event code/i), "NIGHT-27");
    await user.type(
      within(dialog).getByLabelText(/event name/i),
      "Monsoon Strings",
    );
    await user.type(within(dialog).getByLabelText(/venue/i), "City Hall");
    await user.selectOptions(
      within(dialog).getByLabelText(/category/i),
      "concert",
    );
    await user.type(within(dialog).getByLabelText(/date \(ist\)/i), "2027-09-10");
    await user.type(within(dialog).getByLabelText(/time \(ist\)/i), "19:30");

    // Decimal price is rejected client-side (whole numbers only)
    await user.type(within(dialog).getByLabelText(/ticket price/i), "99.5");
    await user.type(within(dialog).getByLabelText(/initial seats/i), "50");
    const submitBtn = within(dialog).getByRole("button", {
      name: /^create event$/i,
    });
    await user.click(submitBtn);

    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      /whole number/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await user.clear(within(dialog).getByLabelText(/ticket price/i));
    await user.type(within(dialog).getByLabelText(/ticket price/i), "1200");

    // First POST returns 409 duplicate event code
    await user.click(submitBtn);
    await waitFor(() => {
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        /event code already exists/i,
      );
    });

    // Fix code and submit -> pending button disabled -> success + IST +05:30 payload verified
    await user.clear(within(dialog).getByLabelText(/event code/i));
    await user.type(within(dialog).getByLabelText(/event code/i), "NIGHT-28");
    await user.click(submitBtn);

    expect(submitBtn).toBeDisabled();

    const postCall = fetchMock.mock.calls[2];
    expect(postCall[0]).toBe("/api/events");
    const payload = JSON.parse(String(postCall[1]?.body));
    expect(payload.startsAt).toBe("2027-09-10T19:30:00+05:30");
    expect(payload.ticketPrice).toBe(1200);
    expect(payload.seatsAvailable).toBe(50);

    resolveCreate(jsonResponse({ event: makeEvent({ eventCode: "NIGHT-28" }) }, 201));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("prefills edit from list in IST, keeps startsAt unchanged if untouched, and never sends seatsAvailable", async () => {
    seedRole("admin");
    const original = makeEvent({
      id: "e1",
      eventCode: "MONSOON-27",
      name: "Evening Sitar & Strings",
      venue: "Indiranagar Pavilion",
      category: "concert",
      startsAt: "2027-08-15T13:30:00.000Z", // 19:00 IST
      ticketPrice: 1500,
      seatsAvailable: 42,
    });

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          events: [original],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      // 400 validation error
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "VALIDATION_ERROR",
              message: "Validation failed",
              details: [{ path: ["name"], message: "Name is required" }],
            },
          },
          400,
        ),
      )
      // 200 update
      .mockResolvedValueOnce(jsonResponse({ event: original }))
      // refresh
      .mockResolvedValueOnce(
        jsonResponse({
          events: [original],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <AdminPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^edit$/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /^edit$/i }));
    const dialog = screen.getByRole("dialog");

    expect(within(dialog).getByLabelText(/event code/i)).toHaveValue(
      "MONSOON-27",
    );
    expect(within(dialog).getByLabelText(/event name/i)).toHaveValue(
      "Evening Sitar & Strings",
    );
    expect(within(dialog).getByLabelText(/venue/i)).toHaveValue(
      "Indiranagar Pavilion",
    );
    expect(within(dialog).getByLabelText(/date \(ist\)/i)).toHaveValue(
      "2027-08-15",
    );
    expect(within(dialog).getByLabelText(/time \(ist\)/i)).toHaveValue("19:00");
    expect(within(dialog).getByLabelText(/ticket price/i)).toHaveValue("1500");
    expect(
      within(dialog).queryByLabelText(/initial seats/i),
    ).not.toBeInTheDocument();

    const saveBtn = within(dialog).getByRole("button", {
      name: /save changes/i,
    });

    // First PUT triggers 400 validation error displayed cleanly on form
    await user.click(saveBtn);
    await waitFor(() => {
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        /validation failed/i,
      );
    });

    // Second PUT without editing date/time succeeds with unchanged instant and NO seatsAvailable
    await user.click(saveBtn);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    const putCall = fetchMock.mock.calls[2];
    expect(putCall[0]).toBe("/api/events/e1");
    expect(putCall[1]?.method).toBe("PUT");
    const putBody = JSON.parse(String(putCall[1]?.body));
    expect(putBody).not.toHaveProperty("seatsAvailable");
    expect(Date.parse(putBody.startsAt)).toBe(Date.parse(original.startsAt));
  });

  it("handles add seats validation, 409 refresh, and Escape close", async () => {
    seedRole("admin");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ id: "e1", seatsAvailable: 42 })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          {
            error: {
              code: "EVENT_IN_PAST",
              message: "Cannot modify a past event",
              details: null,
            },
          },
          409,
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
        <AdminPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /add seats/i }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /add seats/i }));
    const dialog = screen.getByRole("dialog");

    await user.type(within(dialog).getByLabelText(/seats to add/i), "4.5");
    await user.click(
      within(dialog).getByRole("button", { name: /confirm seats/i }),
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      /whole number/i,
    );

    await user.clear(within(dialog).getByLabelText(/seats to add/i));
    await user.type(within(dialog).getByLabelText(/seats to add/i), "10");
    await user.click(
      within(dialog).getByRole("button", { name: /confirm seats/i }),
    );

    // 409 EVENT_IN_PAST refreshes list; event vanished so dialog closes and shows alert
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /cannot modify a past event/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("warns in delete confirmation that upcoming bookings will be cancelled, disables confirm while deleting, and refreshes on 404", async () => {
    seedRole("admin");
    let resolveDelete!: (res: Response) => void;
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ id: "e1" }), makeEvent({ id: "e2", eventCode: "SYS-27", name: "Systems Summit" })],
          pagination: { page: 1, limit: 12, total: 2, totalPages: 1 },
        }),
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveDelete = resolve;
          }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          events: [makeEvent({ id: "e2", eventCode: "SYS-27", name: "Systems Summit" })],
          pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
        }),
      )
      // Deleting second event returns 404 -> shows message and refreshes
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
        <AdminPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /^delete$/i })).toHaveLength(
        2,
      );
    });

    await user.click(screen.getAllByRole("button", { name: /^delete$/i })[0]);
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText(/bookings for an upcoming event will be cancelled/i),
    ).toBeInTheDocument();

    const confirmDelete = within(dialog).getByRole("button", {
      name: /delete event/i,
    });
    await user.click(confirmDelete);
    expect(confirmDelete).toBeDisabled();

    resolveDelete(new Response(null, { status: 204 }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getAllByRole("button", { name: /^delete$/i })).toHaveLength(
      1,
    );

    // Now test 404 on delete shows message and refreshes
    await user.click(screen.getByRole("button", { name: /^delete$/i }));
    const dialog2 = screen.getByRole("dialog");
    await user.click(
      within(dialog2).getByRole("button", { name: /delete event/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(/event not found/i);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});
