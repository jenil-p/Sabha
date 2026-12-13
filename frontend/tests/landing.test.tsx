import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/page";
import { AuthProvider } from "@/context/AuthContext";

const pushMock = vi.fn();
const replaceMock = vi.fn();
const routerMock = {
  push: pushMock,
  replace: replaceMock,
};

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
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

const EXPECTED_CATEGORIES = [
  "concert",
  "conference",
  "sports",
  "theatre",
  "other",
];

describe("Landing page behaviour", () => {
  beforeEach(() => {
    localStorage.clear();
    pushMock.mockReset();
    replaceMock.mockReset();
  });

  it("shows signed-out navigation without My Bookings and points primary links to expected destinations", async () => {
    render(
      <AuthProvider>
        <HomePage />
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

    const signInLinks = screen.getAllByRole("link", { name: /sign in/i });
    expect(signInLinks.length).toBeGreaterThanOrEqual(1);
    for (const link of signInLinks) {
      expect(link).toHaveAttribute("href", "/login");
    }

    const browseLinks = screen.getAllByRole("link", { name: /browse events/i });
    expect(browseLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of browseLinks) {
      expect(link).toHaveAttribute("href", "/events");
    }

    const allHrefValues = screen
      .getAllByRole("link")
      .map((el) => el.getAttribute("href"));

    for (const category of EXPECTED_CATEGORIES) {
      const matches = allHrefValues.filter(
        (href) => href === `/events?category=${category}`,
      );
      expect(matches.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("shows My Bookings when signed in and clears session on Sign out", async () => {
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

    const user = userEvent.setup();
    render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>,
    );

    await waitFor(() => {
      const bookingLinks = screen.getAllByRole("link", {
        name: /my bookings/i,
      });
      expect(bookingLinks.length).toBeGreaterThanOrEqual(1);
      for (const link of bookingLinks) {
        expect(link).toHaveAttribute("href", "/bookings");
      }
    });

    await user.click(screen.getByRole("button", { name: /sign out/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole("link", { name: /my bookings/i }),
      ).not.toBeInTheDocument();
    });
    expect(localStorage.getItem("sabha_token")).toBeNull();
    expect(localStorage.getItem("sabha_user")).toBeNull();
  });

  it("links hero and category tiles cleanly using local category photography", async () => {
    render(
      <AuthProvider>
        <HomePage />
      </AuthProvider>,
    );

    await waitFor(() => {
      const images = screen.getAllByRole("img");
      expect(images).toHaveLength(5);
      for (const img of images) {
        expect(img.getAttribute("src")).toMatch(/^\/images\/cat-/);
      }
    });
  });
});
