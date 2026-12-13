import { isValidCalendarDate } from "./dates";
import type { EventCategory } from "./types";

const VALID_CATEGORIES: readonly EventCategory[] = [
  "concert",
  "conference",
  "sports",
  "theatre",
  "other",
];

const MAX_TICKET_PRICE = 1_000_000;

export interface EventsFilterState {
  name: string;
  venue: string;
  category: EventCategory | "";
  from: string;
  to: string;
  minPrice: string;
  maxPrice: string;
}

export const EMPTY_EVENTS_FILTERS: EventsFilterState = {
  name: "",
  venue: "",
  category: "",
  from: "",
  to: "",
  minPrice: "",
  maxPrice: "",
};

export type ParsedEventsQuery =
  | {
      ok: true;
      filters: EventsFilterState;
      page: number;
    }
  | {
      ok: false;
      error: string;
    };

export function validateFilterValues(filters: EventsFilterState): string | null {
  if (
    filters.category &&
    !VALID_CATEGORIES.includes(filters.category as EventCategory)
  ) {
    return "Selected category is not valid.";
  }

  if (filters.from && !isValidCalendarDate(filters.from)) {
    return "From date must be a valid calendar date.";
  }

  if (filters.to && !isValidCalendarDate(filters.to)) {
    return "To date must be a valid calendar date.";
  }

  if (filters.from && filters.to && filters.from > filters.to) {
    return "From date cannot be after To date.";
  }

  if (filters.minPrice !== "") {
    if (!/^\d+$/.test(filters.minPrice.trim())) {
      return "Min price must be a whole non-negative number.";
    }
    const min = Number(filters.minPrice.trim());
    if (min > MAX_TICKET_PRICE) {
      return "Min price cannot exceed ₹10,00,000.";
    }
  }

  if (filters.maxPrice !== "") {
    if (!/^\d+$/.test(filters.maxPrice.trim())) {
      return "Max price must be a whole non-negative number.";
    }
    const max = Number(filters.maxPrice.trim());
    if (max > MAX_TICKET_PRICE) {
      return "Max price cannot exceed ₹10,00,000.";
    }
  }

  if (filters.minPrice !== "" && filters.maxPrice !== "") {
    if (Number(filters.minPrice.trim()) > Number(filters.maxPrice.trim())) {
      return "Min price cannot exceed max price.";
    }
  }

  return null;
}

export function parseEventsUrlParams(
  searchParams: URLSearchParams,
): ParsedEventsQuery {
  const rawPage = searchParams.get("page")?.trim() ?? "";
  let page = 1;
  if (rawPage !== "") {
    if (!/^\d+$/.test(rawPage) || Number(rawPage) < 1) {
      return {
        ok: false,
        error: "Invalid page parameter in URL. Page must be 1 or greater.",
      };
    }
    page = Number(rawPage);
  }

  const rawCategory = searchParams.get("category")?.trim() ?? "";
  if (
    rawCategory !== "" &&
    !VALID_CATEGORIES.includes(rawCategory as EventCategory)
  ) {
    return {
      ok: false,
      error: `Invalid category "${rawCategory}" in URL.`,
    };
  }

  const filters: EventsFilterState = {
    name: searchParams.get("name")?.trim() ?? "",
    venue: searchParams.get("venue")?.trim() ?? "",
    category: rawCategory as EventCategory | "",
    from: searchParams.get("from")?.trim() ?? "",
    to: searchParams.get("to")?.trim() ?? "",
    minPrice: searchParams.get("minPrice")?.trim() ?? "",
    maxPrice: searchParams.get("maxPrice")?.trim() ?? "",
  };

  const validationError = validateFilterValues(filters);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  return { ok: true, filters, page };
}

export function buildEventsUrlQuery(
  filters: EventsFilterState,
  page: number,
): string {
  const params = new URLSearchParams();
  if (filters.name.trim()) params.set("name", filters.name.trim());
  if (filters.venue.trim()) params.set("venue", filters.venue.trim());
  if (filters.category) params.set("category", filters.category);
  if (filters.from.trim()) params.set("from", filters.from.trim());
  if (filters.to.trim()) params.set("to", filters.to.trim());
  if (filters.minPrice.trim()) params.set("minPrice", filters.minPrice.trim());
  if (filters.maxPrice.trim()) params.set("maxPrice", filters.maxPrice.trim());
  if (page > 1) params.set("page", String(page));

  const qs = params.toString();
  return qs ? `?${qs}` : "";
}
