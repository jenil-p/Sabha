import type { EventCategory } from "./types";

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

export function parseEventsUrlParams(
  _searchParams: URLSearchParams,
): ParsedEventsQuery {
  return { ok: false, error: "Not implemented" };
}

export function buildEventsUrlQuery(
  _filters: EventsFilterState,
  _page: number,
): string {
  return "";
}
