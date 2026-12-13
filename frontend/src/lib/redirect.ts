const DEFAULT_REDIRECT = "/events";

export function sanitizeRedirectPath(
  raw: string | null | undefined,
  fallback = DEFAULT_REDIRECT,
): string {
  if (!raw) {
    return fallback;
  }

  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "https://sabha.local");
    if (parsed.origin !== "https://sabha.local") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function buildLoginRedirectUrl(
  pathname: string,
  search?: string | null,
): string {
  const query = search ? (search.startsWith("?") ? search : `?${search}`) : "";
  const safeTarget = sanitizeRedirectPath(`${pathname}${query}`, "");
  if (!safeTarget) {
    return "/login";
  }
  return `/login?next=${encodeURIComponent(safeTarget)}`;
}
