const IST_TIMEZONE = "Asia/Kolkata";
const CALENDAR_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const istFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: IST_TIMEZONE,
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatPriceInr(amount: number): string {
  if (amount === 0) {
    return "Free";
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

export function isValidCalendarDate(dateStr: string): boolean {
  const match = CALENDAR_DATE_REGEX.exec(dateStr.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function toIstStartOfDay(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (!isValidCalendarDate(trimmed)) {
    return "";
  }
  return `${trimmed}T00:00:00+05:30`;
}

export function toIstEndOfDay(dateStr: string): string {
  const trimmed = dateStr.trim();
  if (!isValidCalendarDate(trimmed)) {
    return "";
  }
  return `${trimmed}T23:59:59+05:30`;
}

export function formatIstDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }

  const parts = istFormatter.formatToParts(date);
  const byType: Record<string, string> = {};
  for (const part of parts) {
    byType[part.type] = part.value;
  }

  const day = byType.day ?? "";
  const month = (byType.month ?? "").toUpperCase();
  const year = byType.year ?? "";
  const hour = byType.hour ?? "";
  const minute = byType.minute ?? "";

  return `${day} ${month} ${year} · ${hour}:${minute} IST`;
}

export function isoToIstDateAndTime(_isoString: string): {
  date: string;
  time: string;
} {
  return { date: "", time: "" };
}

export function istDateAndTimeToIso(_date: string, _time: string): string {
  return "";
}
