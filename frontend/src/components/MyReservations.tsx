"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowClockwise, ArrowRight, CalendarBlank, CalendarDots, CheckCircle, CircleNotch, Clock, Star, WarningCircle, XCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { formatPrice } from "@/lib/priceRules";
import {
  canCancel,
  canChange,
  formatCancelDeadline,
  formatReservationDate,
  formatTimeRange,
  listMyReservations,
  reservationStatus,
  type Reservation,
  type ReservationPeriod,
} from "@/lib/reservations";
import { canReview } from "@/lib/reviews";
import { CancelReservationButton } from "@/components/CancelReservationButton";
import { ChangeReservationButton } from "@/components/ChangeReservationButton";
import { ReviewReservationButton, type ReviewedResult } from "@/components/ReviewReservationButton";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; period: ReservationPeriod; reservations: Reservation[]; total: number; pageIndex: number; loadingMore: boolean; moreError: string | null };

const tabs: { period: ReservationPeriod; label: string }[] = [
  { period: "upcoming", label: "Nadcházející" },
  { period: "past", label: "Proběhlé" },
];

const fallbackError = "Server teď neodpovídá. Pokud byl delší dobu nečinný, probouzí se. Zkuste to za chvíli znovu.";

function mergeById(current: Reservation[], next: Reservation[]): Reservation[] {
  const nextIds = new Set(next.map(({ id }) => id));
  return [...current.filter(({ id }) => !nextIds.has(id)), ...next];
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError ? error.message : fallbackError;
}

export function MyReservations() {
  const [period, setPeriod] = useState<ReservationPeriod>("upcoming");
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [cancelledIds, setCancelledIds] = useState<string[]>([]);
  const [focusCancelledId, setFocusCancelledId] = useState<string | null>(null);
  const [changedIds, setChangedIds] = useState<string[]>([]);
  // A fresh object per change, so the card is focused again when the same one is changed twice.
  const [focusChanged, setFocusChanged] = useState<{ id: string } | null>(null);
  const [reviewed, setReviewed] = useState<Record<string, ReviewedResult>>({});
  const [focusReviewedId, setFocusReviewedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    listMyReservations({ period, pageIndex: 0 })
      .then((page) => {
        if (active) setState({ status: "done", period, reservations: page.itemList, total: page.pageInfo.total, pageIndex: 0, loadingMore: false, moreError: null });
      })
      .catch((error: unknown) => {
        if (active) setState({ status: "error", message: errorMessage(error) });
      });
    return () => {
      active = false;
    };
  }, [period, attempt]);

  useEffect(() => {
    if (focusCancelledId) document.getElementById(`reservation-cancelled-${focusCancelledId}`)?.focus();
  }, [focusCancelledId]);

  useEffect(() => {
    if (focusChanged) document.getElementById(`reservation-changed-${focusChanged.id}`)?.focus();
  }, [focusChanged]);

  useEffect(() => {
    if (focusReviewedId) document.getElementById(`reservation-reviewed-${focusReviewedId}`)?.focus();
  }, [focusReviewedId]);

  async function loadMore() {
    if (state.status !== "done" || state.loadingMore) return;
    const requestPeriod = state.period;
    const nextIndex = state.pageIndex + 1;
    setState({ ...state, loadingMore: true, moreError: null });
    const isSameList = (current: LoadState): current is Extract<LoadState, { status: "done" }> =>
      current.status === "done" && current.period === requestPeriod;
    try {
      const page = await listMyReservations({ period: requestPeriod, pageIndex: nextIndex });
      setState((current) => isSameList(current)
        ? { ...current, reservations: mergeById(current.reservations, page.itemList), total: page.pageInfo.total, pageIndex: nextIndex, loadingMore: false, moreError: null }
        : current);
    } catch (error) {
      setState((current) => isSameList(current) ? { ...current, loadingMore: false, moreError: errorMessage(error) } : current);
    }
  }

  function patchReservation(id: string, patch: Pick<Reservation, "status" | "cancelledAt">) {
    setState((current) => current.status === "done"
      ? { ...current, reservations: current.reservations.map((reservation) => (reservation.id === id ? { ...reservation, ...patch } : reservation)) }
      : current);
    setCancelledIds((ids) => [...ids, id]);
    // An earlier "Termín byl změněn." would contradict the cancelled card.
    setChangedIds((ids) => ids.filter((changedId) => changedId !== id));
    setFocusCancelledId(id);
  }

  function patchChanged(id: string, patch: Pick<Reservation, "startAt" | "endAt" | "totalPrice">) {
    setState((current) => current.status === "done"
      ? { ...current, reservations: current.reservations.map((reservation) => (reservation.id === id ? { ...reservation, ...patch } : reservation)) }
      : current);
    setChangedIds((ids) => (ids.includes(id) ? ids : [...ids, id]));
    setFocusChanged({ id });
    void reloadAfterMove(id);
  }

  async function reloadAfterMove(movedId: string) {
    if (state.status !== "done" || state.loadingMore || state.reservations.length >= state.total) return;
    const { period: requestPeriod, pageIndex } = state;
    const update = (change: (current: Extract<LoadState, { status: "done" }>) => LoadState) =>
      setState((current) => (current.status === "done" && current.period === requestPeriod ? change(current) : current));
    update((current) => ({ ...current, loadingMore: true, moreError: null }));
    try {
      const pages = await Promise.all(
        Array.from({ length: pageIndex + 1 }, (_, index) => listMyReservations({ period: requestPeriod, pageIndex: index })),
      );
      const loaded = pages.reduce<Reservation[]>((list, page) => mergeById(list, page.itemList), []);
      update((current) => {
        const moved = loaded.some(({ id }) => id === movedId) ? [] : current.reservations.filter(({ id }) => id === movedId);
        return { ...current, reservations: [...loaded, ...moved], total: pages[0].pageInfo.total, loadingMore: false };
      });
    } catch (error) {
      update((current) => ({ ...current, loadingMore: false, moreError: errorMessage(error) }));
    }
  }

  const now = new Date();

  return (
    <main id="main-content" className="section-wrap pt-8 pb-20 md:pt-12">
      <h1 className="font-display text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.08] font-semibold tracking-[-.045em]">Moje rezervace</h1>
      <p className="mt-3 text-muted">Nadcházející i odehrané rezervace na jednom místě.</p>

      <div className="mt-8 flex gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.period}
            type="button"
            aria-pressed={period === tab.period}
            onClick={() => setPeriod(tab.period)}
            className={`min-h-11 rounded-full px-5 text-sm font-semibold transition-colors ${period === tab.period ? "bg-foreground text-page" : "border border-line text-muted hover:bg-surface hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {state.status === "loading" && (
        <>
          <p role="status" className="sr-only">Načítání rezervací…</p>
          <ul aria-hidden="true" className="mt-8 grid gap-4">
            {[0, 1, 2].map((key) => (
              <li key={key} className="grid gap-3 rounded-2xl border border-line p-5">
                <div className="h-4 w-1/4 animate-pulse rounded bg-surface" />
                <div className="h-6 w-1/2 animate-pulse rounded bg-surface" />
                <div className="h-4 w-1/3 animate-pulse rounded bg-surface" />
              </li>
            ))}
          </ul>
        </>
      )}

      {state.status === "error" && (
        <div role="alert" className="mt-8 flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface/60 p-6 sm:flex-row sm:items-center">
          <WarningCircle size={28} aria-hidden="true" className="shrink-0 text-red-700 dark:text-red-400" />
          <div className="flex-1">
            <p className="font-semibold">Rezervace se nepodařilo načíst</p>
            <p className="mt-1 text-sm text-muted">{state.message}</p>
          </div>
          <button type="button" onClick={() => setAttempt(attempt + 1)} className="button button-outline gap-2">
            Zkusit znovu <ArrowClockwise size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {state.status === "done" && state.reservations.length === 0 && (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted">
            <CalendarBlank size={26} aria-hidden="true" />
          </span>
          <h2 className="mt-5 font-display text-2xl font-semibold">
            {period === "upcoming" ? "Zatím nemáte žádné nadcházející rezervace" : "Zatím nemáte žádné proběhlé rezervace"}
          </h2>
          <p className="mt-2 max-w-md text-muted">Najděte sportoviště a rezervujte si první kurt.</p>
          <Link href="/venues" className="button button-dark mt-6 gap-2">
            Najít sportoviště <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      )}

      {state.status === "done" && state.reservations.length > 0 && (
        <>
          <ul className="mt-8 grid gap-4">
            {state.reservations.map((reservation) => {
              const status = reservationStatus(reservation, now);
              const venueLabel = reservation.venueName ?? "Sportoviště";
              const courtLabel = reservation.courtName ?? "Kurt byl odstraněn";
              const dateLabel = formatReservationDate(reservation.startAt);
              const timeLabel = formatTimeRange(reservation.startAt, reservation.endAt);
              const upcoming = reservation.status === "ACTIVE" && now.getTime() < new Date(reservation.startAt).getTime();
              return (
                <li key={reservation.id}>
                  <article className={`rounded-2xl border border-line p-5 ${reservation.status === "CANCELLED" ? "bg-surface/40" : "bg-page"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl leading-snug font-semibold tracking-[-.02em]">
                          <Link href={`/venues/${reservation.venueId}`} className="hover:underline">{venueLabel}</Link>
                        </h2>
                        <p className="mt-1 text-sm text-muted">{courtLabel}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${status.className}`}>{status.label}</span>
                    </div>
                    <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <span className="flex items-center gap-1.5"><CalendarBlank size={16} aria-hidden="true" />{dateLabel}</span>
                      <span className="flex items-center gap-1.5"><Clock size={16} aria-hidden="true" />{timeLabel}</span>
                      <span className="font-semibold">{formatPrice(reservation.totalPrice)}</span>
                    </p>
                    {cancelledIds.includes(reservation.id) && (
                      <p id={`reservation-cancelled-${reservation.id}`} tabIndex={-1} role="status" className="mt-3 flex items-center gap-2 text-sm text-brand-900 outline-none dark:text-ball">
                        <CheckCircle size={16} aria-hidden="true" />Rezervace byla zrušena.
                      </p>
                    )}
                    {changedIds.includes(reservation.id) && (
                      <p id={`reservation-changed-${reservation.id}`} tabIndex={-1} role="status" className="mt-3 flex items-center gap-2 text-sm text-brand-900 outline-none dark:text-ball">
                        <CheckCircle size={16} aria-hidden="true" />Termín byl změněn.
                      </p>
                    )}
                    {upcoming && (
                      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                        <p id={`cancel-hint-${reservation.id}`} className="text-sm text-muted">
                          {reservation.courtName === null
                            ? canCancel(reservation, now)
                              ? `Zrušit můžete do ${formatCancelDeadline(reservation.startAt)}.`
                              : "Zrušit lze nejpozději 24 h před začátkem."
                            : canCancel(reservation, now)
                              ? `Změnit nebo zrušit můžete do ${formatCancelDeadline(reservation.startAt)}.`
                              : "Změnit ani zrušit už nejde, lze to nejpozději 24 h před začátkem."}
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                          {reservation.courtName !== null && (canChange(reservation, now) ? (
                            <ChangeReservationButton
                              reservation={reservation}
                              venueLabel={venueLabel}
                              courtLabel={courtLabel}
                              dateLabel={dateLabel}
                              timeLabel={timeLabel}
                              onChanged={(patch) => patchChanged(reservation.id, patch)}
                            />
                          ) : (
                            <button
                              type="button"
                              disabled
                              aria-describedby={`cancel-hint-${reservation.id}`}
                              aria-label={`Změnit termín: ${venueLabel}, ${courtLabel}, ${dateLabel}, ${timeLabel}`}
                              className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-muted opacity-60"
                            >
                              <CalendarDots size={16} aria-hidden="true" /> Změnit termín
                            </button>
                          ))}
                          {canCancel(reservation, now) ? (
                            <CancelReservationButton
                              reservation={reservation}
                              venueLabel={venueLabel}
                              courtLabel={courtLabel}
                              dateLabel={dateLabel}
                              timeLabel={timeLabel}
                              onCancelled={(patch) => patchReservation(reservation.id, patch)}
                            />
                          ) : (
                            <button
                              type="button"
                              disabled
                              aria-describedby={`cancel-hint-${reservation.id}`}
                              aria-label={`Zrušit rezervaci: ${venueLabel}, ${courtLabel}, ${dateLabel}, ${timeLabel}`}
                              className="inline-flex min-h-11 cursor-not-allowed items-center justify-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-muted opacity-60"
                            >
                              <XCircle size={16} aria-hidden="true" /> Zrušit rezervaci
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                    {canReview(reservation, now) && (
                      <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                        {reservation.review && !reviewed[reservation.id] ? (
                          <p className="flex items-center gap-2 text-sm text-muted">
                            Vaše hodnocení
                            <StarRating rating={reservation.review.rating} />
                          </p>
                        ) : reviewed[reservation.id] ? (
                          <p id={`reservation-reviewed-${reservation.id}`} tabIndex={-1} role="status" className="flex flex-wrap items-center gap-2 text-sm text-brand-900 outline-none dark:text-ball">
                            <CheckCircle size={16} aria-hidden="true" />
                            {reviewed[reservation.id].rating === null ? (
                              "Tuto rezervaci už jste ohodnotili."
                            ) : (
                              <>
                                Děkujeme za hodnocení
                                <StarRating rating={reviewed[reservation.id].rating ?? 0} />
                              </>
                            )}
                          </p>
                        ) : (
                          <>
                            <p className="text-sm text-muted">Jak se vám hrálo? Ohodnoťte sportoviště.</p>
                            <ReviewReservationButton
                              reservation={reservation}
                              venueLabel={venueLabel}
                              courtLabel={courtLabel}
                              dateLabel={dateLabel}
                              timeLabel={timeLabel}
                              onReviewed={(result) => {
                                setReviewed((current) => ({ ...current, [reservation.id]: result }));
                                setFocusReviewedId(reservation.id);
                              }}
                            />
                          </>
                        )}
                      </div>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
          {state.moreError && (
            <p role="alert" className="mt-4 flex items-start gap-2 text-sm text-red-700 dark:text-red-300">
              <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{state.moreError}
            </p>
          )}
          {state.reservations.length < state.total && (
            <div className="mt-6 flex justify-center">
              <button type="button" disabled={state.loadingMore} onClick={() => void loadMore()} className="button button-outline gap-2">
                {state.loadingMore && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
                Načíst další
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

function StarRating({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} z 5 hvězdiček`} className="inline-flex text-amber-500">
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} size={16} weight={value <= rating ? "fill" : "regular"} aria-hidden="true" />
      ))}
    </span>
  );
}
