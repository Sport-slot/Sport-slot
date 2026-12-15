"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowClockwise, CalendarBlank, CaretLeft, CaretRight, MapPin, Plus, WarningCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { addDays, pragueToday } from "@/lib/courts";
import { formatPrice } from "@/lib/priceRules";
import { formatTimeRange, reservationStatus } from "@/lib/reservations";
import {
  isIsoDate,
  listVenueReservations,
  reservationHours,
  summarize,
  type CourtSchedule,
  type VenueSchedule,
} from "@/lib/venueReservations";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "notFound" }
  | { status: "notOwner" }
  | { status: "done"; schedule: VenueSchedule };

const dayLabelFormat = new Intl.DateTimeFormat("cs-CZ", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const navButton = "inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line transition-colors hover:border-muted";

function dayLabel(date: string): string {
  return dayLabelFormat.format(new Date(`${date}T12:00:00Z`));
}

function reservationCountLabel(count: number): string {
  if (count === 1) return "1 rezervace";
  if (count >= 2 && count <= 4) return `${count} rezervace`;
  return `${count} rezervací`;
}

function hoursLabel(hours: number): string {
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded.toLocaleString("cs-CZ")} h`;
}

export function VenueReservations({ venueId }: { venueId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const today = pragueToday();
  const requestedDate = searchParams.get("date");
  const date = isIsoDate(requestedDate) ? requestedDate : today;
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [showCancelled, setShowCancelled] = useState(false);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    listVenueReservations(venueId, date)
      .then((schedule) => {
        if (active) setState({ status: "done", schedule });
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 404) setState({ status: "notFound" });
        else if (error instanceof ApiError && error.status === 403) setState({ status: "notOwner" });
        else setState({ status: "error", message: error instanceof ApiError ? error.message : "Rezervace se nepodařilo načíst. Zkontrolujte připojení a zkuste to znovu." });
      });
    return () => {
      active = false;
    };
  }, [venueId, date, attempt]);

  function goTo(next: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === today) params.delete("date");
    else params.set("date", next);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  const venueName = state.status === "done" ? state.schedule.venueName : null;

  return (
    <main id="main-content" className="section-wrap pt-7 pb-16 md:pt-10 md:pb-24">
      <nav aria-label="Drobečková navigace">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          <li>
            <Link href="/venues/mine" className="inline-flex min-h-11 items-center font-medium hover:text-foreground hover:underline">Moje sportoviště</Link>
          </li>
          <li aria-hidden="true"><CaretRight size={12} /></li>
          <li className="max-w-[45vw] truncate">
            <Link href={`/venues/${venueId}`} className="inline-flex min-h-11 items-center font-medium hover:text-foreground hover:underline">
              {venueName ?? "Detail"}
            </Link>
          </li>
          <li aria-hidden="true"><CaretRight size={12} /></li>
          <li aria-current="page" className="font-medium text-foreground">Rezervace</li>
        </ol>
      </nav>

      {(state.status === "notFound" || state.status === "notOwner") ? (
        <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted"><MapPin size={26} aria-hidden="true" /></span>
          <h1 className="mt-5 font-display text-2xl font-semibold">{state.status === "notFound" ? "Sportoviště nenalezeno" : "Rezervace nemůžete zobrazit"}</h1>
          <p className="mt-2 max-w-md text-muted">
            {state.status === "notFound"
              ? "Sportoviště neexistuje nebo bylo odstraněno."
              : "Rezervace vidí jen správce, který sportoviště spravuje."}
          </p>
          <Link href="/venues/mine" className="button button-dark mt-6">Moje sportoviště</Link>
        </div>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-[clamp(2rem,4.5vw,3.25rem)] leading-[1.08] font-semibold tracking-[-.045em]">Rezervace</h1>
              <p className="mt-2 text-base text-muted md:text-lg">{venueName ?? " "}</p>
            </div>
            <button type="button" onClick={() => setAttempt((count) => count + 1)} disabled={state.status === "loading"} className="button button-outline gap-2 disabled:opacity-50">
              <ArrowClockwise size={17} aria-hidden="true" /> Obnovit
            </button>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => goTo(addDays(date, -1))} aria-label="Předchozí den" className={navButton}>
                <CaretLeft size={16} aria-hidden="true" />
              </button>
              <label className="relative inline-flex">
                <span className="sr-only">Den</span>
                <CalendarBlank size={17} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="date"
                  value={date}
                  onChange={(event) => {
                    if (isIsoDate(event.target.value)) goTo(event.target.value);
                  }}
                  className="h-11 rounded-full border border-line bg-page pr-4 pl-10 text-sm font-medium"
                />
              </label>
              <button type="button" onClick={() => goTo(addDays(date, 1))} aria-label="Další den" className={navButton}>
                <CaretRight size={16} aria-hidden="true" />
              </button>
            </div>
            {date !== today && (
              <button type="button" onClick={() => goTo(today)} className="inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-foreground">
                Dnes
              </button>
            )}
            <p aria-live="polite" className="w-full text-sm font-medium first-letter:uppercase sm:ml-auto sm:w-auto">{dayLabel(date)}</p>
          </div>

          {state.status === "loading" && (
            <>
              <p role="status" className="sr-only">Načítám rezervace…</p>
              <div aria-hidden="true" className="mt-8 grid gap-4">
                <div className="h-24 animate-pulse rounded-2xl bg-surface" />
                {[0, 1].map((key) => (
                  <div key={key} className="h-44 animate-pulse rounded-2xl bg-surface" />
                ))}
              </div>
            </>
          )}

          {state.status === "error" && (
            <div role="alert" className="mt-8 flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface/60 p-6 sm:flex-row sm:items-center">
              <WarningCircle size={28} aria-hidden="true" className="shrink-0 text-red-700 dark:text-red-400" />
              <div className="flex-1">
                <p className="font-semibold">Rezervace se nepodařilo načíst</p>
                <p className="mt-1 text-sm text-muted">{state.message}</p>
              </div>
              <button type="button" onClick={() => setAttempt((count) => count + 1)} className="button button-outline gap-2">
                Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
              </button>
            </div>
          )}

          {state.status === "done" && (
            <ScheduleView schedule={state.schedule} venueId={venueId} showCancelled={showCancelled} onShowCancelled={setShowCancelled} />
          )}
        </>
      )}
    </main>
  );
}

function ScheduleView({
  schedule,
  venueId,
  showCancelled,
  onShowCancelled,
}: {
  schedule: VenueSchedule;
  venueId: string;
  showCancelled: boolean;
  onShowCancelled: (value: boolean) => void;
}) {
  const all = useMemo(() => schedule.courtList.flatMap((court) => court.reservationList), [schedule]);
  const totals = summarize(all);
  const cancelledCount = all.length - totals.count;

  if (schedule.courtList.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-16 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-surface text-muted"><CalendarBlank size={26} aria-hidden="true" /></span>
        <h2 className="mt-5 font-display text-2xl font-semibold">Sportoviště zatím nemá kurty</h2>
        <p className="mt-2 max-w-md text-muted">Jakmile přidáte kurt a nastavíte mu ceník, budou si ho hráči moct rezervovat a rezervace uvidíte tady.</p>
        <Link href={`/venues/${venueId}/courts/new`} className="button button-dark mt-6 gap-2"><Plus size={16} aria-hidden="true" /> Přidat kurt</Link>
      </div>
    );
  }

  return (
    <>
      <dl className="mt-8 grid grid-cols-3 gap-3">
        {[
          { label: "Rezervace", value: String(totals.count) },
          { label: "Obsazeno", value: hoursLabel(totals.hours) },
          { label: "Tržba", value: formatPrice(totals.revenue) },
        ].map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-line p-4 sm:p-5">
            <dt className="text-xs font-medium text-muted sm:text-sm">{tile.label}</dt>
            <dd className="mt-1 font-display text-xl font-semibold tabular-nums sm:text-2xl">{tile.value}</dd>
          </div>
        ))}
      </dl>

      {cancelledCount > 0 && (
        <label className="mt-5 inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
          <input type="checkbox" checked={showCancelled} onChange={(event) => onShowCancelled(event.target.checked)} className="size-4 accent-brand-700" />
          Zobrazit zrušené ({cancelledCount})
        </label>
      )}

      <div className="mt-6 grid gap-5">
        {schedule.courtList.map((court) => (
          <CourtCard key={court.id} court={court} showCancelled={showCancelled} />
        ))}
      </div>
    </>
  );
}

function CourtCard({ court, showCancelled }: { court: CourtSchedule; showCancelled: boolean }) {
  const now = new Date();
  const visible = showCancelled ? court.reservationList : court.reservationList.filter((reservation) => reservation.status === "ACTIVE");
  const totals = summarize(court.reservationList);
  const headingId = `court-schedule-${court.id}`;

  return (
    <section aria-labelledby={headingId} className="rounded-2xl border border-line bg-page">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 id={headingId} className="font-display text-lg font-semibold break-words">{court.name}</h2>
          <p className="text-sm text-muted">{court.sport}</p>
        </div>
        <p className="text-sm text-muted tabular-nums">
          {totals.count === 0 ? "Volno celý den" : `${reservationCountLabel(totals.count)} · ${hoursLabel(totals.hours)}`}
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">Na tento den tu nikdo nemá rezervaci.</p>
      ) : (
        <ul className="divide-y divide-line">
          {visible.map((reservation) => {
            const status = reservationStatus(reservation, now);
            const cancelled = reservation.status === "CANCELLED";
            return (
              <li key={reservation.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 sm:grid-cols-[8rem_minmax(0,1fr)_6rem_7.5rem] ${cancelled ? "text-muted" : ""}`}>
                <p className={`font-semibold tabular-nums ${cancelled ? "line-through" : ""}`}>{formatTimeRange(reservation.startAt, reservation.endAt)}</p>
                <span className={`justify-self-end rounded-full px-2.5 py-1 text-xs font-semibold sm:order-last ${status.className}`}>{status.label}</span>
                <p className="min-w-0 break-words">
                  {reservation.playerName}
                  <span className="text-muted"> · {hoursLabel(reservationHours(reservation))}</span>
                </p>
                <p className="text-right text-sm tabular-nums sm:text-base">{formatPrice(reservation.totalPrice)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
