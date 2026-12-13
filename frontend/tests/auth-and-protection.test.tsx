import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ApiError, listMyBookings } from "@/lib/api";
import { AuthProvider } from "@/context/AuthContext";
import LoginPage from "@/app/login/page";
import RegisterPage from "@/app/register/page";
import EventsPlaceholderPage from "@/app/events/page";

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

describe("Auth state, forms, navigation and route protection", () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockReset();
    pushMock.mockReset();
    currentPathname = "/events";
    currentSearch = "";
    vi.restoreAllMocks();
  });

  it("redirects unauthenticated users to /login preserving path and query string", async () => {
    currentPathname = "/events";
    currentSearch = "category=concert&minPrice=500";

    render(
      <AuthProvider>
        <ProtectedRoute>
          <div>Secret ticket catalogue</div>
        </ProtectedRoute>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith(
        "/login?next=%2Fevents%3Fcategory%3Dconcert%26minPrice%3D500",
      );
    });
    expect(screen.queryByText("Secret ticket catalogue")).not.toBeInTheDocument();
  });

  it("renders protected content for authenticated users stored in localStorage", async () => {
    localStorage.setItem("sabha_token", "valid-token");
    localStorage.setItem(
      "sabha_user",
      JSON.stringify({
        id: "u1",
        name: "Asha Rao",
        email: "asha@example.com",
        role: "user",
        createdAt: "2026-12-01T00:00:00.000Z",
      }),
    );

    render(
      <AuthProvider>
        <ProtectedRoute>
          <div>Secret ticket catalogue</div>
        </ProtectedRoute>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText("Secret ticket catalogue")).toBeInTheDocument();
    });
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("shows My Bookings in navigation only when signed in and renders shared footer", async () => {
    const { rerender } = render(
      <AuthProvider>
        <Navbar />
        <Footer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("link", { name: /^events$/i })).toHaveAttribute(
        "href",
        "/events",
      );
    });
    expect(
      screen.queryByRole("link", { name: /my bookings/i }),
    ).not.toBeInTheDocument();

    localStorage.setItem("sabha_token", "valid-token");
    localStorage.setItem(
      "sabha_user",
      JSON.stringify({
        id: "u1",
        name: "Asha Rao",
        email: "asha@example.com",
        role: "user",
        createdAt: "2026-12-01T00:00:00.000Z",
      }),
    );

    rerender(
      <AuthProvider key="authed">
        <Navbar />
        <Footer />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(
        screen.getAllByRole("link", { name: /my bookings/i }).length,
      ).toBeGreaterThanOrEqual(1);
    });
  });

  it("renders login form with loading state, 401 error message, and safe next redirect", async () => {
    currentPathname = "/login";
    currentSearch = "next=%2Fevents%3Fcategory%3Dtheatre";

    let resolveFetch!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText(/email/i), "asha@example.com");
    await user.type(screen.getByLabelText(/password/i), "wrong-pass-1");

    const submit = screen.getByRole("button", { name: /sign in/i });
    await user.click(submit);

    expect(submit).toBeDisabled();

    resolveFetch(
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

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /invalid email or password/i,
      );
    });
    expect(submit).toBeEnabled();
    expect(replaceMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        token: "fresh-jwt",
        user: {
          id: "u1",
          name: "Asha Rao",
          email: "asha@example.com",
          role: "user",
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      }),
    );

    await user.click(submit);

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/events?category=theatre");
    });
    expect(localStorage.getItem("sabha_token")).toBe("fresh-jwt");
  });

  it("blocks open-redirect targets after login by falling back to /events", async () => {
    currentPathname = "/login";
    currentSearch = "next=https%3A%2F%2Fevil.example%2Fsteal";

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse({
          token: "fresh-jwt",
          user: {
            id: "u1",
            name: "Asha Rao",
            email: "asha@example.com",
            role: "user",
            createdAt: "2026-12-01T00:00:00.000Z",
          },
        }),
      ),
    );

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <LoginPage />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText(/email/i), "asha@example.com");
    await user.type(screen.getByLabelText(/password/i), "correct-pass-1");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/events");
    });
  });

  it("shows 409 duplicate email error on register form and disables submit while pending", async () => {
    currentPathname = "/register";

    let resolveFetch!: (res: Response) => void;
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <RegisterPage />
      </AuthProvider>,
    );

    await user.type(screen.getByLabelText(/name/i), "Asha Rao");
    await user.type(screen.getByLabelText(/email/i), "asha@example.com");
    await user.type(screen.getByLabelText(/password/i), "password123");

    const submit = screen.getByRole("button", { name: /create account/i });
    await user.click(submit);

    expect(submit).toBeDisabled();

    resolveFetch(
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

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /email is already registered/i,
      );
    });
    expect(submit).toBeEnabled();
  });

  it("protects placeholder /events route cleanly when signed out", async () => {
    currentPathname = "/events";
    currentSearch = "";

    render(
      <AuthProvider>
        <EventsPlaceholderPage />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Fevents");
    });
  });

  it("blocks regular users on requireAdmin routes and redirects cleanly", async () => {
    localStorage.setItem("sabha_token", "valid-token");
    localStorage.setItem(
      "sabha_user",
      JSON.stringify({
        id: "u1",
        name: "Asha Rao",
        email: "asha@example.com",
        role: "user",
        createdAt: "2026-12-01T00:00:00.000Z",
      }),
    );

    render(
      <AuthProvider>
        <ProtectedRoute requireAdmin>
          <div>Admin only panel</div>
        </ProtectedRoute>
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/events");
    });
    expect(screen.queryByText("Admin only panel")).not.toBeInTheDocument();
  });

  it("clears session and redirects to /login when a non-login call returns 401", async () => {
    currentPathname = "/events";
    localStorage.setItem("sabha_token", "expired-token");
    localStorage.setItem(
      "sabha_user",
      JSON.stringify({
        id: "u1",
        name: "Asha Rao",
        email: "asha@example.com",
        role: "user",
        createdAt: "2026-12-01T00:00:00.000Z",
      }),
    );

    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValueOnce(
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
      ),
    );

    function SessionConsumer() {
      return (
        <button
          type="button"
          onClick={() => {
            void listMyBookings().catch((err) => {
              if (!(err instanceof ApiError)) throw err;
            });
          }}
        >
          Trigger expired request
        </button>
      );
    }

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <SessionConsumer />
      </AuthProvider>,
    );

    await user.click(
      screen.getByRole("button", { name: /trigger expired request/i }),
    );

    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/login?next=%2Fevents");
    });
    expect(localStorage.getItem("sabha_token")).toBeNull();
    expect(localStorage.getItem("sabha_user")).toBeNull();
  });
});
