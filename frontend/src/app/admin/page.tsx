"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AddSeatsDialog } from "@/components/admin/AddSeatsDialog";
import { DeleteEventDialog } from "@/components/admin/DeleteEventDialog";
import { EventFormDialog } from "@/components/admin/EventFormDialog";
import { ApiError, listEvents } from "@/lib/api";
import { formatIstDateTime, formatPriceInr } from "@/lib/dates";
import type { EventDto, PaginationDto } from "@/lib/types";

const EVENTS_PER_PAGE = 12;

type ParsedPage = { ok: true; page: number } | { ok: false; error: string };

function parseAdminPage(rawPage: string | null): ParsedPage {
  if (!rawPage || rawPage.trim() === "") {
    return { ok: true, page: 1 };
  }
  const trimmed = rawPage.trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) {
    return {
      ok: false,
      error: "Invalid page parameter in URL. Page must be 1 or greater.",
    };
  }
  return { ok: true, page: Number(trimmed) };
}

function buildAdminUrl(page: number): string {
  return page > 1 ? `/admin?page=${page}` : "/admin";
}

function AdminContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawPage = searchParams.get("page");
  const parsedPage = useMemo(() => parseAdminPage(rawPage), [rawPage]);

  const [events, setEvents] = useState<EventDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto>({
    page: 1,
    limit: EVENTS_PER_PAGE,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  const [formState, setFormState] = useState<{
    open: boolean;
    mode: "create" | "edit";
    event: EventDto | null;
  }>({ open: false, mode: "create", event: null });
  const [addSeatsEvent, setAddSeatsEvent] = useState<EventDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventDto | null>(null);

  const requestCounterRef = useRef(0);

  const loadEvents = useCallback(async (): Promise<EventDto[] | null> => {
    if (!parsedPage.ok) {
      setIsLoading(false);
      return null;
    }

    const requestId = ++requestCounterRef.current;
    setIsLoading(true);
    setFetchError(null);

    try {
      const result = await listEvents({
        page: parsedPage.page,
        limit: EVENTS_PER_PAGE,
      });

      if (requestId !== requestCounterRef.current) {
        return null;
      }

      if (
        result.pagination.totalPages > 0 &&
        parsedPage.page > result.pagination.totalPages
      ) {
        router.replace(buildAdminUrl(result.pagination.totalPages));
        return result.events;
      }

      if (result.pagination.totalPages === 0 && parsedPage.page > 1) {
        router.replace("/admin");
        return result.events;
      }

      setEvents(result.events);
      setPagination(result.pagination);
      return result.events;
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
  }, [parsedPage, router]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  async function handleFormConflict(
    status: number,
    code: string,
    message: string,
    targetId: string | null,
  ): Promise<boolean> {
    const refreshed = await loadEvents();
    const stillExists =
      targetId && refreshed ? refreshed.some((e) => e.id === targetId) : false;

    if (status === 404 || (code === "EVENT_IN_PAST" && !stillExists)) {
      setFormState({ open: false, mode: "create", event: null });
      setBannerMessage(message);
      return false;
    }
    return true;
  }

  async function handleSeatsConflict(
    status: number,
    code: string,
    message: string,
  ): Promise<boolean> {
    const targetId = addSeatsEvent?.id ?? null;
    const refreshed = await loadEvents();
    const stillExists =
      targetId && refreshed ? refreshed.some((e) => e.id === targetId) : false;

    if (status === 404 || (code === "EVENT_IN_PAST" && !stillExists)) {
      setAddSeatsEvent(null);
      setBannerMessage(message);
      return false;
    }
    return true;
  }

  return (
    <div className="min-h-screen bg-cream text-forest flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 md:px-12 pt-12 pb-20">
        <div className="mb-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-2">
              Administration
            </span>
            <h1 className="font-display text-4xl sm:text-5xl md:text-6xl text-forest leading-none">
              Manage Events
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              setBannerMessage(null);
              setFormState({ open: true, mode: "create", event: null });
            }}
            className="self-start sm:self-auto px-6 py-3 rounded-full bg-forest text-cream text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            Create event
          </button>
        </div>

        {bannerMessage ? (
          <div
            role="alert"
            className="mb-8 rounded-[14px] border-2 border-forest/25 bg-cream-tint px-5 py-4 text-sm font-medium text-forest flex items-center justify-between gap-4"
          >
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="px-4 py-1.5 rounded-full border border-forest text-xs font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {!parsedPage.ok ? (
          <div
            role="alert"
            className="rounded-[20px] border-2 border-forest/25 bg-cream-tint p-8 text-center flex flex-col items-center gap-4"
          >
            <h2 className="font-display text-2xl text-forest m-0">
              Invalid page parameter
            </h2>
            <p className="text-sm text-forest/80 m-0">{parsedPage.error}</p>
            <button
              type="button"
              onClick={() => router.replace("/admin")}
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold cursor-pointer"
            >
              Reset page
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
            <button
              type="button"
              onClick={() => void loadEvents()}
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-[20px] border-2 border-forest/15 bg-cream-tint p-12 text-center flex flex-col items-center gap-4">
            <h2 className="font-display text-2xl text-forest m-0">
              No upcoming events yet
            </h2>
            <p className="text-sm text-forest/75 m-0">
              Create an event to publish seats for booking.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8 mb-14">
              {events.map((item) => (
                <article
                  key={item.id}
                  className="bg-cream border-2 border-forest/18 rounded-[20px] p-2.5 flex flex-col h-full"
                >
                  <div
                    className="relative rounded-[14px] p-5 overflow-hidden flex flex-col justify-between min-h-[154px]"
                    style={{
                      background:
                        "linear-gradient(148deg, #015D47 0%, #013B2D 60%, #012B20 100%)",
                    }}
                  >
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none poster-rings"
                    />
                    <div className="relative z-10 flex items-start justify-between gap-2">
                      <span className="font-mono-code text-[10px] bg-cream text-forest px-3 py-1 rounded-full font-semibold uppercase tracking-widest">
                        {item.category.toUpperCase()}
                      </span>
                      <span className="font-mono-code text-[11px] text-cream/75 uppercase tracking-widest">
                        {item.eventCode}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl text-cream relative z-10 mt-4 leading-[1.05]">
                      {item.name}
                    </h2>
                  </div>

                  <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3">
                    <p className="text-sm text-forest/80 m-0">{item.venue}</p>

                    <div className="flex items-baseline justify-between gap-2 font-mono-code">
                      <span className="text-base font-semibold text-forest">
                        {formatPriceInr(item.ticketPrice)}
                      </span>
                      <span className="text-xs uppercase text-forest/75">
                        {item.seatsAvailable} seats left
                      </span>
                    </div>

                    <span className="font-mono-code text-[11px] uppercase text-forest/75">
                      {formatIstDateTime(item.startsAt)}
                    </span>

                    <div className="h-px bg-forest/15 mt-auto my-2" />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setBannerMessage(null);
                          setFormState({
                            open: true,
                            mode: "edit",
                            event: item,
                          });
                        }}
                        className="px-4 py-2 rounded-full border-2 border-forest text-forest text-xs font-semibold hover:bg-forest hover:text-cream transition-colors cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerMessage(null);
                          setAddSeatsEvent(item);
                        }}
                        className="px-4 py-2 rounded-full bg-forest text-cream text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                      >
                        Add seats
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBannerMessage(null);
                          setDeleteTarget(item);
                        }}
                        className="px-4 py-2 rounded-full border border-forest/35 text-forest/80 text-xs font-semibold hover:bg-cream-tint transition-colors cursor-pointer ml-auto"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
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
                    onClick={() =>
                      router.replace(buildAdminUrl(pagination.page - 1))
                    }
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
                      onClick={() => router.replace(buildAdminUrl(pageNum))}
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
                    onClick={() =>
                      router.replace(buildAdminUrl(pagination.page + 1))
                    }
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

      <EventFormDialog
        open={formState.open}
        mode={formState.mode}
        initialEvent={formState.event}
        onClose={() =>
          setFormState({ open: false, mode: "create", event: null })
        }
        onSuccess={async (msg) => {
          setBannerMessage(msg);
          await loadEvents();
        }}
        onConflictOrNotFound={(status, code, msg) =>
          handleFormConflict(status, code, msg, formState.event?.id ?? null)
        }
      />

      <AddSeatsDialog
        event={addSeatsEvent}
        onClose={() => setAddSeatsEvent(null)}
        onSuccess={async (msg) => {
          setBannerMessage(msg);
          await loadEvents();
        }}
        onConflictOrNotFound={handleSeatsConflict}
      />

      <DeleteEventDialog
        event={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onSuccess={async (msg) => {
          setBannerMessage(msg);
          await loadEvents();
        }}
        onConflictOrNotFound={async (msg) => {
          setBannerMessage(msg);
          await loadEvents();
        }}
      />
    </div>
  );
}

export default function AdminPage() {
  return (
    <ProtectedRoute requireAdmin>
      <Suspense fallback={null}>
        <AdminContent />
      </Suspense>
    </ProtectedRoute>
  );
}
