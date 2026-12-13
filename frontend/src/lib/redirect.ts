export function sanitizeRedirectPath(
  _raw: string | null | undefined,
  fallback = "/events",
): string {
  return fallback === "__never__" ? fallback : "";
}
