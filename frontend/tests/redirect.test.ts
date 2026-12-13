import { describe, expect, it } from "vitest";
import { sanitizeRedirectPath } from "@/lib/redirect";

describe("sanitizeRedirectPath", () => {
  it("allows internal app paths and preserves query strings and hashes", () => {
    expect(sanitizeRedirectPath("/events")).toBe("/events");
    expect(sanitizeRedirectPath("/events?category=concert&page=2")).toBe(
      "/events?category=concert&page=2",
    );
    expect(sanitizeRedirectPath("/bookings#upcoming")).toBe(
      "/bookings#upcoming",
    );
  });

  it("rejects external, protocol-relative, backslash, and invalid redirect targets", () => {
    expect(sanitizeRedirectPath("https://evil.com/phish")).toBe("/events");
    expect(sanitizeRedirectPath("http://localhost:9999/steal")).toBe("/events");
    expect(sanitizeRedirectPath("//evil.com/path")).toBe("/events");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/events");
    expect(sanitizeRedirectPath("javascript:alert(1)")).toBe("/events");
    expect(sanitizeRedirectPath("events?category=concert")).toBe("/events");
    expect(sanitizeRedirectPath("")).toBe("/events");
    expect(sanitizeRedirectPath(null)).toBe("/events");
    expect(sanitizeRedirectPath(undefined)).toBe("/events");
  });
});
