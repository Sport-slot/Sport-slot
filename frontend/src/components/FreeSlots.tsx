"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowClockwise, CalendarCheck, CaretLeft, CaretRight, CheckCircle, CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { ApiError, type DayOfWeek } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { addDays, dayOfWeekOf, getCourtAvailability, pragueToday, type CourtAvailability, type CourtSlot } from "@/lib/courts";
import { formatPrice, listPriceRules, type PriceRule } from "@/lib/priceRules";
import { createReservation, formatReservationDate, formatTimeRange, type CreatedReservation } from "@/lib/reservations";
import type { Court } from "@/lib/venues";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; availability: CourtAvailability };

type Booking = {
  court: Court;
  date: string;
  dayOfWeek: DayOfWeek;
  slots: CourtSlot[];
};

const stripDays = 14;
const shortDayNames: Record<DayOfWeek, string> = { 1: "Po", 2: "Út", 3: "St", 4: "Čt", 5: "Pá", 6: "So", 7: "Ne" };
const longDayNames: Record<DayOfWeek, string> = { 1: "Pondělí", 2: "Úterý", 3: "Středa", 4: "Čtvrtek", 5: "Pátek", 6: "Sobota", 7: "Neděle" };
const monthNames = ["ledna", "února", "března", "dubna", "května", "června", "července", "srpna", "září", "října", "listopadu", "prosince"];
const partsOfDay = [
  { label: "Dopoledne", from: 0, to: 12 },
  { label: "Odpoledne", from: 12, to: 17 },
  { label: "Večer", from: 17, to: 24 },
];
const loginReason = "Rezervaci potvrdíte po přihlášení. Po přihlášení budete pokračovat tady.";

function dateParts(date: string): { day: number; month: number } {
  const [, month, day] = date.split("-").map(Number);
  return { day, month };
}

function longDate(date: string): string {
  const { day, month } = dateParts(date);
  return `${longDayNames[dayOfWeekOf(date)]} ${day}. ${monthNames[month - 1]}`;
}

export function priceAt(rules: PriceRule[], dayOfWeek: DayOfWeek, slot: Pick<CourtSlot, "startTime" | "endTime">): number | undefined {
  return rules.find((rule) => rule.dayOfWeek === dayOfWeek && rule.startTime <= slot.startTime && slot.endTime <= rule.endTime)?.pricePerHour;
}

export function isPriced(rules: PriceRule[] | null, dayOfWeek: DayOfWeek, slot: CourtSlot): boolean {
  return rules === null || priceAt(rules, dayOfWeek, slot) !== undefined;
}

export function freeRunFrom(slots: CourtSlot[], index: number, rules: PriceRule[] | null, dayOfWeek: DayOfWeek): CourtSlot[] {
  const run = [slots[index]];
  for (let next = index + 1; next < slots.length; next++) {
    if (!slots[next].free || slots[next].startAt !== run[run.length - 1].endAt || !isPriced(rules, dayOfWeek, slots[next])) break;
    run.push(slots[next]);
  }
  return run;
}

export function FreeSlots({ courts }: { courts: Court[] }) {
  const [today] = useState(pragueToday);
  const [selectedCourtId, setSelectedCourtId] = useState(courts[0].id);
  const court = courts.find((item) => item.id === selectedCourtId) ?? courts[0];
  const courtId = court.id;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [stripStart, setStripStart] = useState(today);
  const [date, setDate] = useState(today);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [rules, setRules] = useState<{ courtId: string; items: PriceRule[] | null } | null>(null);
  const [rulesAttempt, setRulesAttempt] = useState(0);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [selectedHours, setSelectedHours] = useState(1);
  const [bookingDone, setBookingDone] = useState(false);

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    getCourtAvailability(courtId, date)
      .then((availability) => {
        if (active) setState({ status: "done", availability });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState({
          status: "error",
          message: error instanceof ApiError ? error.message : "Termíny se nepodařilo načíst. Zkuste to za chvíli znovu.",
        });
      });
    return () => {
      active = false;
    };
  }, [courtId, date, attempt]);

  useEffect(() => {
    let active = true;
    listPriceRules(courtId)
      .then((items) => {
        if (active) setRules({ courtId, items });
      })
      .catch(() => {
        if (active) setRules({ courtId, items: null });
      });
    return () => {
      active = false;
    };
  }, [courtId, rulesAttempt]);

  function pickCourt(id: string) {
    setSelectedCourtId(id);
    setBooking(null);
  }

  function pickDate(day: string) {
    setDate(day);
    setBooking(null);
  }

  function reloadRules() {
    setRules(null);
    setRulesAttempt((count) => count + 1);
  }

  function closeBooking() {
    setBooking(null);
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) headingRef.current?.focus();
    });
  }

  function refresh() {
    setAttempt((count) => count + 1);
  }

  function shiftStrip(days: number) {
    const next = addDays(stripStart, days);
    const start = next < today ? today : next;
    setStripStart(start);
    pickDate(start);
  }

  function openBooking(availability: CourtAvailability, index: number) {
    setBooking({ court, date: availability.date, dayOfWeek: availability.dayOfWeek, slots: freeRunFrom(availability.slotList, index, priceRules, availability.dayOfWeek) });
    setSelectedHours(1);
    setBookingDone(false);
  }

  const priceRules = rules?.courtId === courtId ? rules.items : null;
  const rulesFailed = rules?.courtId === courtId && rules.items === null;

  return (
    <section aria-labelledby="free-slots-title" className="mt-16 md:mt-20">
      <h3 ref={headingRef} tabIndex={-1} id="free-slots-title" className="outline-none font-display text-xl leading-snug font-semibold tracking-[-.02em] md:text-2xl">Volné termíny</h3>

      {courts.length > 1 && (
        <div role="group" aria-label="Kurt" className="-mx-5 mt-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {courts.map((item) => {
            const selected = item.id === courtId;
            return (
              <button key={item.id} type="button" aria-pressed={selected} onClick={() => pickCourt(item.id)} className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors ${selected ? "border-foreground bg-foreground text-page" : "border-line hover:border-muted"}`}>
                {item.name}
              </button>
            );
          })}
        </div>
      )}

      <DayStrip today={today} stripStart={stripStart} date={date} onPick={pickDate} onShift={shiftStrip} />

      <div className="mt-8">
        {state.status === "loading" && (
          <>
            <p role="status" className="sr-only">Načítám termíny…</p>
            <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {Array.from({ length: 8 }, (_, index) => <div key={index} className="h-[4.25rem] animate-pulse rounded-xl bg-surface" />)}
            </div>
          </>
        )}
        {state.status === "error" && (
          <div role="alert" className="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4 text-sm">
            <p className="flex-1">{state.message}</p>
            <button type="button" onClick={refresh} className="button button-outline min-h-11 gap-2 px-4 py-2">
              Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {rulesFailed && (
          <div role="alert" className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-line p-4 text-sm">
            <p className="flex-1">Ceny se nepodařilo načíst, bez nich nejde rezervaci potvrdit.</p>
            <button type="button" onClick={reloadRules} className="button button-outline min-h-11 gap-2 px-4 py-2">
              Načíst ceny znovu <ArrowClockwise size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {state.status === "done" && (
          <DaySlots
            availability={state.availability}
            rules={priceRules}
            selectedStartAts={booking && !bookingDone ? booking.slots.slice(0, selectedHours).map((slot) => slot.startAt) : []}
            onSelect={(index) => openBooking(state.availability, index)}
          />
        )}
      </div>

      {booking && (
        <BookingDialog
          key={`${booking.court.id}-${booking.slots[0].startAt}`}
          booking={booking}
          rules={priceRules}
          rulesFailed={rulesFailed}
          onHoursChange={setSelectedHours}
          onBooked={() => setBookingDone(true)}
          onClose={closeBooking}
          onAvailabilityChanged={refresh}
        />
      )}
    </section>
  );
}

const navButton = "hidden size-11 shrink-0 items-center justify-center rounded-full border border-line transition-colors hover:border-foreground disabled:pointer-events-none disabled:opacity-35 sm:flex";

export function DayStrip({
  today,
  stripStart,
  date,
  onPick,
  onShift,
}: {
  today: string;
  stripStart: string;
  date: string;
  onPick: (day: string) => void;
  onShift: (days: number) => void;
}) {
  const dates = Array.from({ length: stripDays }, (_, index) => addDays(stripStart, index));

  return (
    <div className="mt-4 flex items-center gap-2">
      <button type="button" onClick={() => onShift(-7)} disabled={stripStart <= today} aria-label="Dřívější dny" className={navButton}>
        <CaretLeft size={16} aria-hidden="true" />
      </button>
      <div role="group" aria-label="Den" className="-mx-5 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-5 pb-1 sm:mx-0 sm:px-0">
        {dates.map((day) => {
          const selected = day === date;
          const { day: dayNumber, month } = dateParts(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={selected}
              aria-label={`${day === today ? "Dnes, " : ""}${longDate(day)}`}
              onClick={() => onPick(day)}
              className={`flex min-w-14 flex-1 shrink-0 flex-col items-center rounded-2xl border px-2 py-2 transition-colors ${selected ? "border-foreground bg-foreground text-page" : "border-line hover:border-muted"}`}
            >
              <span className={`text-xs ${selected ? "text-page/70" : "text-muted"}`}>{day === today ? "Dnes" : shortDayNames[dayOfWeekOf(day)]}</span>
              <span className="text-lg leading-tight font-semibold tabular-nums">{dayNumber}</span>
              <span className={`text-[11px] ${selected ? "text-page/70" : "text-muted"}`}>{month}.</span>
            </button>
          );
        })}
      </div>
      <button type="button" onClick={() => onShift(7)} aria-label="Další dny" className={navButton}>
        <CaretRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function slotState(slot: CourtSlot, now: number, priced: boolean): "free" | "unpriced" | "taken" | "past" {
  if (slot.free) return priced ? "free" : "unpriced";
  return Date.parse(slot.startAt) <= now ? "past" : "taken";
}

export function DaySlots({
  availability,
  rules,
  selectedStartAts,
  currentStartAts,
  onSelect,
}: {
  availability: CourtAvailability;
  rules: PriceRule[] | null;
  selectedStartAts: string[];
  /** Hours of the reservation being changed; also switches the grid from "open booking dialog" to "pick a start" wording. */
  currentStartAts?: string[];
  onSelect: (index: number) => void;
}) {
  const picking = currentStartAts !== undefined;
  const now = Date.now();
  if (availability.openTime === null) {
    return <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">Tento den je kurt zavřený. Vyberte jiný den.</p>;
  }
  if (availability.slotList.length === 0) {
    return <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">Pro tento den nejsou žádné celé hodiny.</p>;
  }
  const freeCount = availability.slotList.filter((slot) => slot.free).length;
  const bookableCount = availability.slotList.filter((slot) => slot.free && isPriced(rules, availability.dayOfWeek, slot)).length;
  const groups = partsOfDay
    .map((part) => ({
      ...part,
      slots: availability.slotList.filter((slot) => {
        const hour = Number(slot.startTime.slice(0, 2));
        return hour >= part.from && hour < part.to;
      }),
    }))
    .filter((group) => group.slots.length > 0);

  return (
    <>
      <p role="status" className="text-sm text-muted">
        <span className="font-semibold text-foreground">{longDate(availability.date)}</span>
        {" · "}otevřeno {availability.openTime}–{availability.closeTime}
        {" · "}{freeCount === 0 ? "vše obsazeno" : `volných ${freeCount} z ${availability.slotList.length} hodin`}
      </p>
      <div className="mt-6 grid gap-8">
        {groups.map((group) => (
          <div key={group.label}>
            <h4 className="text-sm font-semibold text-muted">{group.label}</h4>
            <ul aria-label={`Termíny: ${group.label}`} className={`mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 ${picking ? "" : "lg:grid-cols-4"}`}>
              {group.slots.map((slot) => {
                const index = availability.slotList.indexOf(slot);
                const price = rules === null ? undefined : priceAt(rules, availability.dayOfWeek, slot);
                const current = slotState(slot, now, isPriced(rules, availability.dayOfWeek, slot));
                const selected = selectedStartAts.includes(slot.startAt);
                const own = currentStartAts?.some((startAt) => Date.parse(startAt) === Date.parse(slot.startAt)) ?? false;
                const tone = selected
                  ? "border-foreground bg-foreground text-page"
                  : current === "free"
                    ? "border-brand-500 bg-ball text-brand-900 hover:border-brand-900"
                    : current === "taken" || current === "unpriced"
                      ? "border-line bg-surface text-muted"
                      : "border-dashed border-line text-muted/70";
                const content = (
                  <>
                    <span>
                      <span className="block font-semibold tabular-nums">{slot.startTime}–{slot.endTime}</span>
                      <span className="block text-xs">{current === "free" ? "Volné" : current === "unpriced" ? "Bez ceny" : current === "taken" ? "Obsazeno" : "Proběhlo"}</span>
                      {own && <span className="block text-xs font-semibold">Současný termín</span>}
                    </span>
                    {current === "free" && price !== undefined && <span className="font-semibold tabular-nums">{formatPrice(price)}</span>}
                  </>
                );
                return (
                  <li key={slot.startAt}>
                    {current === "free" ? (
                      <button type="button" {...(picking ? { "aria-pressed": selected } : { "aria-haspopup": "dialog" as const })} onClick={() => onSelect(index)} className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors ${own ? "ring-2 ring-brand-500/50 ring-offset-2 ring-offset-page " : ""}${tone}`}>
                        {content}
                      </button>
                    ) : (
                      <div className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${own ? "ring-2 ring-brand-500/50 ring-offset-2 ring-offset-page " : ""}${tone}`}>{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      {bookableCount > 0 && (
        <p className="mt-6 text-sm text-muted">
          {picking ? "Vyberte nový začátek. Délka rezervace zůstane stejná." : "Klikněte na volnou hodinu. Délku rezervace zvolíte v dalším kroku."}
        </p>
      )}
      {freeCount > bookableCount && (
        <p className="mt-6 text-sm text-muted">
          {bookableCount === 0
            ? "Kurt zatím nemá pro tento den nastavený ceník, proto ho nejde rezervovat."
            : "Hodiny „Bez ceny“ nemají v ceníku kurtu cenu, proto je nejde rezervovat."}
        </p>
      )}
    </>
  );
}

function BookingDialog({
  booking,
  rules,
  rulesFailed,
  onHoursChange,
  onBooked,
  onClose,
  onAvailabilityChanged,
}: {
  booking: Booking;
  rules: PriceRule[] | null;
  rulesFailed: boolean;
  onHoursChange: (hours: number) => void;
  onBooked: () => void;
  onClose: () => void;
  onAvailabilityChanged: () => void;
}) {
  const { user, loading, openLogin } = useAuth();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [hours, setHours] = useState(1);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const [booked, setBooked] = useState<CreatedReservation | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const slots = booking.slots.slice(0, hours);
  const prices = rules === null ? [] : slots.map((slot) => priceAt(rules, booking.dayOfWeek, slot));
  const total = rules !== null && prices.every((price): price is number => price !== undefined) ? prices.reduce((sum, price) => sum + price, 0) : undefined;
  const titleId = "booking-dialog-title";

  function close() {
    dialogRef.current?.close();
  }

  function markStale(message: string) {
    setError(message);
    setStale(true);
    onAvailabilityChanged();
  }

  async function book() {
    if (!user) {
      close();
      openLogin(loginReason);
      return;
    }
    setPending(true);
    setError(null);
    try {
      const result = await createReservation({ courtId: booking.court.id, startAt: slots[0].startAt, endAt: slots[slots.length - 1].endAt });
      setBooked(result);
      onBooked();
      onAvailabilityChanged();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        close();
        openLogin(loginReason);
      } else if (caught instanceof ApiError && caught.code.endsWith("slotNotAvailable")) {
        markStale("Tenhle termín už není volný. Termíny jsme aktualizovali, vyberte prosím jiný.");
      } else if (caught instanceof ApiError && caught.code.endsWith("reservationInPast")) {
        markStale("Tenhle termín už začal. Termíny jsme aktualizovali, vyberte prosím jiný.");
      } else if (caught instanceof ApiError && caught.status === 404) {
        markStale("Kurt už není k dispozici. Termíny jsme aktualizovali.");
      } else if (caught instanceof ApiError && caught.status < 500) {
        setError(caught.message);
      } else {
        setError("Rezervaci se nepodařilo vytvořit. Zkuste to znovu.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !pending) close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-line bg-page p-0 text-left text-foreground shadow-[0_40px_120px_-40px_rgba(10,30,20,.7)] backdrop:bg-brand-900/55 backdrop:backdrop-blur-sm"
    >
      {booked ? (
        <div role="status" className="p-6 sm:p-7">
          <span className="flex size-11 items-center justify-center rounded-xl bg-ball text-brand-900">
            <CheckCircle size={22} aria-hidden="true" />
          </span>
          <h2 id={titleId} className="mt-4 font-display text-xl font-semibold">Rezervace je vytvořená</h2>
          <ul className="mt-3 grid gap-1 text-sm leading-relaxed text-muted">
            <li className="font-semibold text-foreground">{booking.court.name}</li>
            <li>{formatReservationDate(booked.startAt)}, {formatTimeRange(booked.startAt, booked.endAt)}</li>
            <li>Celková cena: {formatPrice(booked.totalPrice)}</li>
            <li className="break-all text-xs">Číslo rezervace: {booked.id}</li>
          </ul>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={close} className="button button-outline">Zavřít</button>
            <Link href="/reservations" className="button button-dark">Zobrazit moje rezervace</Link>
          </div>
        </div>
      ) : (
        <div className="p-6 sm:p-7">
          <span className="flex size-11 items-center justify-center rounded-xl bg-ball text-brand-900">
            <CalendarCheck size={22} aria-hidden="true" />
          </span>
          <h2 id={titleId} className="mt-4 font-display text-xl font-semibold">Potvrdit rezervaci</h2>
          <p className="mt-2 text-sm text-muted">{booking.court.name} · {longDate(booking.date)}</p>

          <dl className="mt-5 grid gap-3 rounded-xl border border-line p-4 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">Čas</dt>
              <dd className="font-semibold tabular-nums">{slots[0].startTime}–{slots[slots.length - 1].endTime}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">{booking.slots.length > 1 ? <label htmlFor="booking-hours">Délka</label> : "Délka"}</dt>
              <dd>
                {booking.slots.length > 1 ? (
                  <select
                    id="booking-hours"
                    value={hours}
                    disabled={pending || stale}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setHours(next);
                      onHoursChange(next);
                    }}
                    className="min-h-11 rounded-xl border border-line bg-page px-3 py-2 font-semibold"
                  >
                    {booking.slots.map((slot, index) => (
                      <option key={slot.startAt} value={index + 1}>{index + 1} h (do {slot.endTime})</option>
                    ))}
                  </select>
                ) : (
                  <span className="font-semibold">1 h</span>
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 border-t border-line pt-3">
              <dt className="text-muted">Orientační cena</dt>
              <dd className="font-semibold tabular-nums">{rulesFailed ? "Nepodařilo se načíst" : rules === null ? "Načítám…" : total !== undefined ? formatPrice(total) : "Chybí v ceníku"}</dd>
            </div>
          </dl>

          {rules !== null && total === undefined && !stale && (
            <p className="mt-3 text-sm text-muted">Pro tento čas nemá kurt v ceníku cenu, rezervaci proto nelze potvrdit.</p>
          )}

          {error && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
              <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{error}
            </p>
          )}

          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" disabled={pending} onClick={close} className="button button-outline">
              {stale ? "Vybrat jiný termín" : "Zavřít"}
            </button>
            {!stale && (
              <button type="button" disabled={pending || loading || total === undefined} onClick={() => void book()} className="button button-primary gap-2 disabled:cursor-not-allowed disabled:opacity-70">
                {pending && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
                {pending ? "Rezervujeme…" : "Potvrdit rezervaci"}
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
