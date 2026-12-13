"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { BookingCard } from "@/components/bookings/BookingCard";
import { CancelBookingDialog } from "@/components/bookings/CancelBookingDialog";
import { ApiError, listMyBookings } from "@/lib/api";
import type { MyBookingItemDto, PaginationDto } from "@/lib/types";

const BOOKINGS_PER_PAGE = 12;

type ParsedPage = { ok: true; page: number } | { ok: false; error: string };

function parseBookingsPage(rawPage: string | null): ParsedPage {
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

function buildBookingsUrl(page: number): string {
  return page > 1 ? `/bookings?page=${page}` : "/bookings";
}

function MyBookingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawPage = searchParams.get("page");

  const parsedPage = useMemo(() => parseBookingsPage(rawPage), [rawPage]);

  const [bookings, setBookings] = useState<MyBookingItemDto[]>([]);
  const [pagination, setPagination] = useState<PaginationDto>({
    page: 1,
    limit: BOOKINGS_PER_PAGE,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] =
    useState<MyBookingItemDto | null>(null);

  const requestCounterRef = useRef(0);

  const loadBookings = useCallback(async () => {
    if (!parsedPage.ok) {
      setIsLoading(false);
      return;
    }

    const requestId = ++requestCounterRef.current;
    setIsLoading(true);
    setFetchError(null);

    try {
      const result = await listMyBookings({
        page: parsedPage.page,
        limit: BOOKINGS_PER_PAGE,
      });

      if (requestId !== requestCounterRef.current) {
        return;
      }

      if (
        result.pagination.totalPages > 0 &&
        parsedPage.page > result.pagination.totalPages
      ) {
        router.replace(buildBookingsUrl(result.pagination.totalPages));
        return;
      }

      if (result.pagination.totalPages === 0 && parsedPage.page > 1) {
        router.replace("/bookings");
        return;
      }

      setBookings(result.bookings);
      setPagination(result.pagination);
    } catch (err) {
      if (requestId !== requestCounterRef.current) {
        return;
      }
      if (err instanceof ApiError) {
        setFetchError(err.message);
      } else {
        setFetchError("Could not load bookings. Please try again.");
      }
    } finally {
      if (requestId === requestCounterRef.current) {
        setIsLoading(false);
      }
    }
  }, [parsedPage, router]);

  useEffect(() => {
    void loadBookings();
  }, [loadBookings]);

  function handlePageChange(nextPage: number) {
    router.replace(buildBookingsUrl(nextPage));
  }

  return (
    <div className="min-h-screen bg-cream text-forest flex flex-col">
      <Navbar />

      <main className="flex-1 w-full max-w-7xl mx-auto px-5 md:px-12 pt-12 pb-20">
        <div className="mb-10">
          <span className="font-mono-code text-xs uppercase tracking-widest text-forest/70 block mb-2">
            Account
          </span>
          <h1 className="font-display text-4xl sm:text-5xl md:text-6xl text-forest leading-none">
            My Bookings
          </h1>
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
              onClick={() => router.replace("/bookings")}
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold cursor-pointer"
            >
              Reset page
            </button>
          </div>
        ) : isLoading ? (
          <div className="rounded-[20px] border-2 border-forest/15 bg-cream-tint p-12 text-center">
            <p className="font-mono-code text-sm uppercase tracking-wider text-forest/75 m-0">
              Loading bookings...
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
              onClick={() => void loadBookings()}
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : bookings.length === 0 ? (
          <div className="rounded-[20px] border-2 border-forest/15 bg-cream-tint p-12 text-center flex flex-col items-center gap-4">
            <h2 className="font-display text-2xl text-forest m-0">
              No bookings yet
            </h2>
            <p className="text-sm text-forest/75 m-0">
              Find an upcoming event to reserve seats at live availability.
            </p>
            <Link
              href="/events"
              className="px-6 py-2.5 rounded-full bg-forest text-cream text-sm font-semibold no-underline"
            >
              Browse events
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-8 mb-14">
              {bookings.map((booking) => (
                <BookingCard
                  key={booking.id}
                  booking={booking}
                  onRequestCancel={(item) => {
                    setBannerMessage(null);
                    setSelectedBooking(item);
                  }}
                />
              ))}
            </div>

            {pagination.totalPages > 0 ? (
              <div className="flex flex-col items-center justify-center pt-4">
                <span className="font-mono-code text-[13px] text-forest/75 uppercase mb-5">
                  Page {pagination.page} of {pagination.totalPages} ·{" "}
                  {pagination.total}{" "}
                  {pagination.total === 1 ? "booking" : "bookings"}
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

      <CancelBookingDialog
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
        onSuccess={async () => {
          setBannerMessage("Booking cancelled and seats returned.");
          await loadBookings();
        }}
        onConflict={async (message) => {
          setBannerMessage(message);
          await loadBookings();
        }}
      />
    </div>
  );
}

export default function MyBookingsPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={null}>
        <MyBookingsContent />
      </Suspense>
    </ProtectedRoute>
  );
}
