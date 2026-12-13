"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { BookingDialog } from "@/components/events/BookingDialog";
import { EventCard } from "@/components/events/EventCard";
import { ApiError, listEvents, searchEvents } from "@/lib/api";
import { toIstEndOfDay, toIstStartOfDay } from "@/lib/dates";
import {
  buildEventsUrlQuery,
  EMPTY_EVENTS_FILTERS,
  parseEventsUrlParams,
  validateFilterValues,
  type EventsFilterState,
} from "@/lib/eventsQuery";
import type { BookingDto, EventCategory, EventDto, PaginationDto } from "@/lib/types";

const EVENTS_PER_PAGE = 12;

function hasAnyFilter(filters: EventsFilterState): boolean {
  return Boolean(
    filters.name ||
      filters.venue ||
      filters.category ||
      filters.from ||
      filters.to ||
      filters.minPrice ||
      filters.maxPrice,
  );
}

function EventsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryString = searchParams.toString();

  const parsedQuery = useMemo(
    () => parseEventsUrlParams(new URLSearchParams(queryString)),
    [queryString],
  );

  const [draftFilters, setDraftFilters] = useState<EventsFilterState>(
    parsedQuery.ok ? parsedQuery.filters : EMPTY_EVENTS_FILTERS,
  );
  const [filterValidationError, setFilterValidationError] = useState<
    string | null
  >(null);

  const [events, setEvents] = useState<EventDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto>({
    page: 1,
    limit: EVENTS_PER_PAGE,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [pageBanner, setPageBanner] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const requestCounterRef = useRef(0);

  useEffect(() => {
    if (parsedQuery.ok) {
      setDraftFilters(parsedQuery.filters);
      setFilterValidationError(null);
    }
  }, [parsedQuery]);

  const fetchCurrentEvents = useCallback(async (): Promise<EventDto[] | null> => {
    if (!parsedQuery.ok) {
      setIsLoading(false);
      return null;
    }

    const requestId = ++requestCounterRef.current;
    setIsLoading(true);
    setFetchError(null);

    const { filters, page } = parsedQuery;

    try {
      const response = hasAnyFilter(filters)
        ? await searchEvents({
            name: filters.name || undefined,
            venue: filters.venue || undefined,
            category: filters.category || undefined,
            from: filters.from ? toIstStartOfDay(filters.from) : undefined,
            to: filters.to ? toIstEndOfDay(filters.to) : undefined,
            minPrice:
              filters.minPrice !== "" ? Number(filters.minPrice) : undefined,
            maxPrice:
              filters.maxPrice !== "" ? Number(filters.maxPrice) : undefined,
            page,
            limit: EVENTS_PER_PAGE,
          })
        : await listEvents({ page, limit: EVENTS_PER_PAGE });

      if (requestId !== requestCounterRef.current) {
        return null;
      }

      setEvents(response.events);
      setPagination(response.pagination);
      return response.events;
    } catch (err) {
      if (requestId !== requestCounterRef.current) {
        return null;
      }

      if (err instanceof ApiError) {
        setFetchError(err.message);
      } else {
        setFetchError("Could not load events. Please try again.");
      }
      return null;
    } finally {
      if (requestId === requestCounterRef.current) {
        setIsLoading(false);
      }
    }
  }, [parsedQuery]);

  useEffect(() => {
    void fetchCurrentEvents();
  }, [fetchCurrentEvents]);

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPageBanner(null);

    const error = validateFilterValues(draftFilters);
    if (error) {
      setFilterValidationError(error);
      return;
    }

    setFilterValidationError(null);
    const nextQs = buildEventsUrlQuery(draftFilters, 1);
    router.replace(`/events${nextQs}`);
  }

  function handleReset() {
    setDraftFilters(EMPTY_EVENTS_FILTERS);
    setFilterValidationError(null);
    setPageBanner(null);
    router.replace("/events");
  }

  function handlePageChange(nextPage: number) {
    if (!parsedQuery.ok) {
      return;
    }
    const nextQs = buildEventsUrlQuery(parsedQuery.filters, nextPage);
    router.replace(`/events${nextQs}`);
  }

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) ?? null,
    [events, selectedEventId],
  );

  function handleBookingSuccess(booking: BookingDto) {
    setEvents((prev) =>
      prev.map((item) =>
        item.id === booking.eventId
          ? {
              ...item,
              seatsAvailable: Math.max(0, item.seatsAvailable - booking.tickets),
            }
          : item,
      ),
    );
  }

  async function handleUnavailableOrConflict(
    eventId: string,
  ): Promise<EventDto | null> {
    const refreshed = await fetchCurrentEvents();
    if (!refreshed) {
      return null;
    }
    const updated = refreshed.find((item) => item.id === eventId) ?? null;
    if (!updated) {
      setSelectedEventId(null);
      setPageBanner("This event is no longer available.");
      return null;
    }
    return updated;
  }

  return (
    <div className="min-h-screen bg-cream text-forest flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 md:px-12 pt-12 pb-20">
        <div className="mb-10">
          <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-2">
            Live catalogue
          </span>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl text-forest leading-none">
            Upcoming Events
          </h1>
        </div>

        {/* Filter & Search Bar */}
        <form
          onSubmit={handleApplyFilters}
          className="bg-cream-tint border-2 border-forest/18 p-5 sm:p-6 md:p-7 mb-10 rounded-[20px]"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-5 items-end">
            <div className="flex flex-col lg:col-span-2">
              <label
                htmlFor="search-name"
                className="text-xs font-mono-code text-forest/75 mb-2 uppercase"
              >
                Event Name
              </label>
              <input
                type="text"
                id="search-name"
                placeholder="Search by event name"
                value={draftFilters.name}
                onChange={(e) =>
                  setDraftFilters((prev) => ({ ...prev, name: e.target.value }))
                }
                className="sabha-input"
              />
            </div>

            <div className="flex flex-col lg:col-span-2">
              <label
                htmlFor="search-venue"
                className="text-xs font-mono-code text-forest/75 mb-2 uppercase"
              >
                Venue
              </label>
              <input
                type="text"
                id="search-venue"
                placeholder="Search by venue"
                value={draftFilters.venue}
                onChange={(e) =>
                  setDraftFilters((prev) => ({
                    ...prev,
                    venue: e.target.value,
                  }))
                }
                className="sabha-input"
              />
            </div>

            <div className="flex flex-col lg:col-span-2">
              <label
                htmlFor="filter-category"
                className="text-xs font-mono-code text-forest/75 mb-2 uppercase"
              >
                Category
              </label>
              <div className="relative w-full">
                <select
                  id="filter-category"
                  value={draftFilters.category}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      category: e.target.value as EventCategory | "",
                    }))
                  }
                  className="sabha-select"
                >
                  <option value="">All categories</option>
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                  <option value="other">Other</option>
                </select>
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-forest"
                >
                  <path
                    d="M6 9L12 15L18 9"
                    stroke="#015D47"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            <div className="flex flex-col lg:col-span-2">
              <span className="text-xs font-mono-code text-forest/75 mb-2 uppercase">
                Date Range (IST)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="date"
                  id="filter-date-from"
                  aria-label="From date"
                  value={draftFilters.from}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      from: e.target.value,
                    }))
                  }
                  className="sabha-input"
                />
                <input
                  type="date"
                  id="filter-date-to"
                  aria-label="To date"
                  value={draftFilters.to}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({ ...prev, to: e.target.value }))
                  }
                  className="sabha-input"
                />
              </div>
            </div>

            <div className="flex flex-col lg:col-span-2">
              <span className="text-xs font-mono-code text-forest/75 mb-2 uppercase">
                Price Range (INR)
              </span>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  id="filter-price-min"
                  aria-label="Min price"
                  placeholder="Min ₹"
                  min={0}
                  value={draftFilters.minPrice}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      minPrice: e.target.value,
                    }))
                  }
                  className="sabha-input"
                />
                <input
                  type="number"
                  id="filter-price-max"
                  aria-label="Max price"
                  placeholder="Max ₹"
                  min={0}
                  value={draftFilters.maxPrice}
                  onChange={(e) =>
                    setDraftFilters((prev) => ({
                      ...prev,
                      maxPrice: e.target.value,
                    }))
                  }
                  className="sabha-input"
                />
              </div>
            </div>

            <div className="lg:col-span-2 flex justify-end gap-3 pt-2 lg:pt-0">
              <button
                type="button"
                onClick={handleReset}
                className="px-6 py-3 border-2 border-forest text-forest text-[15px] font-semibold rounded-full hover:bg-cream transition-colors cursor-pointer"
              >
                Reset
              </button>
              <button
                type="submit"
                className="px-8 py-3 bg-forest text-cream text-[15px] font-semibold rounded-full hover:opacity-90 transition-opacity cursor-pointer"
              >
                Apply
              </button>
            </div>
          </div>

          {filterValidationError ? (
            <div
              role="alert"
              className="mt-5 rounded-[12px] border border-forest/35 bg-cream px-4 py-3 text-sm font-medium text-forest"
            >
              {filterValidationError}
            </div>
          ) : null}
        </form>

        {/* Status Banners */}
        {pageBanner ? (
          <div
            role="alert"
            className="mb-8 rounded-[14px] border-2 border-forest/25 bg-cream-tint px-5 py-4 text-sm font-medium text-forest flex items-center justify-between gap-4"
          >
            <span>{pageBanner}</span>
            <button
              type="button"
              onClick={() => setPageBanner(null)}
              className="px-4 py-1.5 rounded-full border border-forest text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {!parsedQuery.ok ? (
          <div
            role="alert"
            className="rounded-[20px] border-2 border-forest/25 bg-cream-tint p-8 text-center flex flex-col items-center gap-4"
          >
            <h2 className="font-display text-2xl text-forest m-0">
              Invalid event filter parameters
            </h2>
            <p className="text-sm text-forest/80 m-0">{parsedQuery.error}</p>
            <button
              type="button"
              onClick={handleReset}
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        ) : isLoading ? (
          <div className="rounded-[20px] border-2 border-forest/15 bg-cream-tint p-12 text-center">
            <p className="font-mono-code text-sm uppercase tracking-wider text-forest/75 m-0">
              Loading events...
            </p>
          </div>
        ) : fetchError ? (
          <div
            role="alert"
            className="rounded-[20px] border-2 border-forest/25 bg-cream-tint p-8 text-center flex flex-col items-center gap-4"
          >
            <p className="text-base font-medium text-forest m-0">{fetchError}</p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="px-5 py-2.5 rounded-full border-2 border-forest text-forest text-sm font-semibold cursor-pointer"
              >
                Reset filters
              </button>
              <button
                type="button"
                onClick={() => void fetchCurrentEvents()}
                className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold cursor-pointer"
              >
                Retry
              </button>
            </div>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-[20px] border-2 border-forest/15 bg-cream-tint p-12 text-center flex flex-col items-center gap-4">
            <h2 className="font-display text-2xl text-forest m-0">
              No upcoming events match your search
            </h2>
            <p className="text-sm text-forest/75 m-0">
              Try adjusting your dates, category, or price range.
            </p>
            {hasAnyFilter(parsedQuery.filters) || parsedQuery.page > 1 ? (
              <button
                type="button"
                onClick={handleReset}
                className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold cursor-pointer"
              >
                Reset filters
              </button>
            ) : null}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8 mb-14">
              {events.map((item) => (
                <EventCard
                  key={item.id}
                  event={item}
                  onBook={(ev) => {
                    setPageBanner(null);
                    setSelectedEventId(ev.id);
                  }}
                />
              ))}
            </div>

            {pagination.totalPages > 0 ? (
              <div className="flex flex-col items-center justify-center pt-4">
                <span className="font-mono-code text-[13px] text-forest/75 uppercase mb-5">
                  Page {pagination.page} of {pagination.totalPages} ·{" "}
                  {pagination.total}{" "}
                  {pagination.total === 1 ? "event" : "events"}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => handlePageChange(pagination.page - 1)}
                    className="px-5 py-2.5 border border-forest/20 text-forest text-[14px] font-medium rounded-full disabled:text-forest/40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Previous
                  </button>
                  {Array.from(
                    { length: pagination.totalPages },
                    (_, index) => index + 1,
                  ).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      onClick={() => handlePageChange(pageNum)}
                      className={
                        pageNum === pagination.page
                          ? "w-10 h-10 flex items-center justify-center bg-forest text-cream border-2 border-forest text-[14px] font-semibold rounded-full cursor-pointer"
                          : "w-10 h-10 flex items-center justify-center border-2 border-forest/20 text-forest hover:border-forest text-[14px] font-medium rounded-full cursor-pointer"
                      }
                    >
                      {pageNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() => handlePageChange(pagination.page + 1)}
                    className="px-5 py-2.5 border-2 border-forest/20 text-forest hover:border-forest text-[14px] font-medium rounded-full disabled:text-forest/40 disabled:border-forest/15 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </main>

      <Footer />

      <BookingDialog
        event={selectedEvent}
        onClose={() => setSelectedEventId(null)}
        onSuccess={handleBookingSuccess}
        onUnavailableOrConflict={handleUnavailableOrConflict}
      />
    </div>
  );
}

export default function EventsPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <EventsPageContent />
      </Suspense>
    </ProtectedRoute>
  );
}
