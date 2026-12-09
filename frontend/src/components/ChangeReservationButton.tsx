"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowClockwise, CalendarDots, CircleNotch, WarningCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { addDays, dayOfWeekOf, getCourtAvailability, pragueToday, type CourtAvailability, type CourtSlot } from "@/lib/courts";
import { formatPrice, listPriceRules, type PriceRule } from "@/lib/priceRules";
import {
  formatReservationDate,
  formatTimeRange,
  updateReservation,
  withOwnHoursFree,
  type Reservation,
  type UpdatedReservation,
} from "@/lib/reservations";
import { DaySlots, DayStrip, freeRunFrom, priceAt } from "@/components/FreeSlots";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; availability: CourtAvailability };

type ChangePatch = Pick<UpdatedReservation, "startAt" | "endAt" | "totalPrice">;

const hourMs = 60 * 60 * 1000;

export function ChangeReservationButton({
  reservation,
  venueLabel,
  courtLabel,
  dateLabel,
  timeLabel,
  onChanged,
}: {
  reservation: Reservation;
  venueLabel: string;
  courtLabel: string;
  dateLabel: string;
  timeLabel: string;
  onChanged: (patch: ChangePatch) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  // After a successful change the page focuses its "Termín byl změněn." line; don't pull focus back here.
  const changedRef = useRef(false);

  // The dialog (and its data loading) only exists while open, so a list of cards stays cheap.
  useEffect(() => {
    if (open && !dialogRef.current?.open) dialogRef.current?.showModal();
  }, [open]);

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)} aria-label={`Změnit termín: ${venueLabel}, ${courtLabel}, ${dateLabel}, ${timeLabel}`} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-foreground transition-colors hover:border-foreground hover:bg-surface">
        <CalendarDots size={16} aria-hidden="true" /> Změnit termín
      </button>

      {open && (
        <dialog
          ref={dialogRef}
          aria-labelledby={`change-title-${reservation.id}`}
          aria-describedby={`change-description-${reservation.id}`}
          onClose={() => {
            setOpen(false);
            if (changedRef.current) changedRef.current = false;
            else triggerRef.current?.focus();
          }}
          onCancel={(event) => {
            if (pending) event.preventDefault();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget && !pending) dialogRef.current?.close();
          }}
          className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto rounded-2xl border border-line bg-page p-0 text-left text-foreground shadow-[0_40px_120px_-40px_rgba(10,30,20,.7)] backdrop:bg-brand-900/55 backdrop:backdrop-blur-sm"
        >
          <ChangeDialogBody
            reservation={reservation}
            venueLabel={venueLabel}
            courtLabel={courtLabel}
            dateLabel={dateLabel}
            timeLabel={timeLabel}
            pending={pending}
            setPending={setPending}
            onChanged={(patch) => {
              changedRef.current = true;
              onChanged(patch);
            }}
            close={() => dialogRef.current?.close()}
          />
        </dialog>
      )}
    </>
  );
}

function ChangeDialogBody({
  reservation,
  venueLabel,
  courtLabel,
  dateLabel,
  timeLabel,
  pending,
  setPending,
  onChanged,
  close,
}: {
  reservation: Reservation;
  venueLabel: string;
  courtLabel: string;
  dateLabel: string;
  timeLabel: string;
  pending: boolean;
  setPending: (pending: boolean) => void;
  onChanged: (patch: ChangePatch) => void;
  close: () => void;
}) {
  const [today] = useState(pragueToday);
  // The reservation may be far ahead of the 14-day strip, so open on its own day.
  const [firstDay] = useState(() => {
    const own = pragueToday(new Date(reservation.startAt));
    return own < today ? today : own;
  });
  const [stripStart, setStripStart] = useState(firstDay);
  const [date, setDate] = useState(firstDay);
  const [attempt, setAttempt] = useState(0);
  const [rulesAttempt, setRulesAttempt] = useState(0);
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [rules, setRules] = useState<PriceRule[] | null>(null);
  const [rulesError, setRulesError] = useState<string | null>(null);
  const [selection, setSelection] = useState<CourtSlot[]>([]);
  const [shortNote, setShortNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

  const hours = Math.max(1, Math.round((Date.parse(reservation.endAt) - Date.parse(reservation.startAt)) / hourMs));

  useEffect(() => {
    let active = true;
    setState({ status: "loading" });
    getCourtAvailability(reservation.courtId, date)
      .then((availability) => {
        if (active) setState({ status: "done", availability: withOwnHoursFree(availability, reservation) });
      })
      .catch((caught: unknown) => {
        if (!active) return;
        setState({
          status: "error",
          message: caught instanceof ApiError ? caught.message : "Termíny se nepodařilo načíst. Zkuste to za chvíli znovu.",
        });
      });
    return () => {
      active = false;
    };
  }, [reservation, date, attempt]);

  useEffect(() => {
    let active = true;
    setRulesError(null);
    listPriceRules(reservation.courtId)
      .then((items) => {
        if (active) setRules(items);
      })
      .catch((caught: unknown) => {
        if (active) setRulesError(caught instanceof ApiError ? caught.message : "Ceník se nepodařilo načíst. Zkuste to za chvíli znovu.");
      });
    return () => {
      active = false;
    };
  }, [reservation.courtId, rulesAttempt]);

  function clearSelection() {
    setSelection([]);
    setShortNote(null);
  }

  function pickDate(day: string) {
    setDate(day);
    clearSelection();
    setError(null);
  }

  function shiftStrip(days: number) {
    const next = addDays(stripStart, days);
    const start = next < today ? today : next;
    setStripStart(start);
    pickDate(start);
  }

  function retry() {
    setAttempt((count) => count + 1);
    setRulesAttempt((count) => count + 1);
  }

  function pickSlot(availability: CourtAvailability, index: number) {
    setError(null);
    const run = freeRunFrom(availability.slotList, index, rules, availability.dayOfWeek).slice(0, hours);
    if (run.length < hours) {
      setSelection([]);
      setShortNote(`Od ${availability.slotList[index].startTime} nejsou volné ${hours} h za sebou. Vyberte jiný začátek.`);
      return;
    }
    setSelection(run);
    setShortNote(null);
  }

  function reloadSlots(message: string) {
    setError(message);
    clearSelection();
    setAttempt((count) => count + 1);
  }

  const dayOfWeek = state.status === "done" ? state.availability.dayOfWeek : dayOfWeekOf(date);
  const prices = rules === null ? [] : selection.map((slot) => priceAt(rules, dayOfWeek, slot.startTime));
  const newPrice = rules !== null && selection.length > 0 && prices.every((price): price is number => price !== undefined) ? prices.reduce((sum, price) => sum + price, 0) : undefined;
  const newStartAt = selection[0]?.startAt;
  const newEndAt = selection[selection.length - 1]?.endAt;
  const unchanged = newStartAt !== undefined && Date.parse(newStartAt) === Date.parse(reservation.startAt) && Date.parse(newEndAt) === Date.parse(reservation.endAt);
  const canSubmit = !pending && !blocked && newPrice !== undefined && !unchanged;
  const loadError = rulesError ?? (state.status === "error" ? state.message : null);

  async function change() {
    if (!canSubmit || newStartAt === undefined || newEndAt === undefined) return;
    setPending(true);
    setError(null);
    try {
      const result = await updateReservation({ id: reservation.id, startAt: newStartAt, endAt: newEndAt });
      onChanged({ startAt: result.startAt, endAt: result.endAt, totalPrice: result.totalPrice });
      close();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code.endsWith("slotNotAvailable")) {
        reloadSlots("Tenhle termín už není volný. Termíny jsme aktualizovali, vyberte prosím jiný.");
      } else if (caught instanceof ApiError && caught.code.endsWith("reservationInPast")) {
        reloadSlots("Tenhle termín už začal. Termíny jsme aktualizovali, vyberte prosím jiný.");
      } else if (caught instanceof ApiError && (caught.status === 404 || caught.status === 409 || caught.code.endsWith("changeTooLate"))) {
        // Nothing the player picks next can fix these, so stop offering the submit button.
        setError(caught.message);
        setBlocked(true);
      } else if (caught instanceof ApiError && caught.status < 500) {
        setError(caught.message);
      } else {
        setError("Termín se nepodařilo změnit. Zkuste to znovu.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="p-6 sm:p-7">
      <span className="flex size-11 items-center justify-center rounded-xl bg-ball text-brand-900">
        <CalendarDots size={22} aria-hidden="true" />
      </span>
      <h2 id={`change-title-${reservation.id}`} className="mt-4 font-display text-xl font-semibold">Změnit termín</h2>
      <ul id={`change-description-${reservation.id}`} className="mt-3 grid gap-1 text-sm leading-relaxed text-muted">
        <li className="font-semibold text-foreground">{venueLabel} · {courtLabel}</li>
        <li>{dateLabel}, {timeLabel}</li>
        <li>{formatPrice(reservation.totalPrice)}</li>
      </ul>
      <p className="mt-4 text-sm text-muted">Délka rezervace zůstane stejná ({hours} h). Vyberte nový začátek.</p>

      <DayStrip today={today} stripStart={stripStart} date={date} onPick={pickDate} onShift={shiftStrip} />

      <div className="mt-6">
        {loadError ? (
          <div role="alert" className="flex flex-wrap items-center gap-4 rounded-xl border border-line p-4 text-sm">
            <p className="flex-1">{loadError}</p>
            <button type="button" onClick={retry} className="button button-outline min-h-11 gap-2 px-4 py-2">
              Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
            </button>
          </div>
        ) : rules === null || state.status !== "done" ? (
          <>
            <p role="status" className="sr-only">Načítám termíny…</p>
            <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-[4.25rem] animate-pulse rounded-xl bg-surface" />)}
            </div>
          </>
        ) : (
          <DaySlots
            availability={state.availability}
            rules={rules}
            selectedStartAts={selection.map((slot) => slot.startAt)}
            currentStartAts={[reservation.startAt, ...Array.from({ length: hours - 1 }, (_, index) => new Date(Date.parse(reservation.startAt) + (index + 1) * hourMs).toISOString())]}
            onSelect={(index) => pickSlot(state.availability, index)}
          />
        )}
      </div>

      {shortNote && <p className="mt-4 rounded-xl bg-surface p-3 text-sm">{shortNote}</p>}

      {selection.length > 0 && newPrice !== undefined && (
        <p role="status" className="mt-4 rounded-xl border border-line p-4 text-sm">
          <span className="block font-semibold">Nový termín: {formatReservationDate(newStartAt)}, {formatTimeRange(newStartAt, newEndAt)}</span>
          <span className="mt-1 block text-muted">
            Nová cena: {formatPrice(newPrice)}
            {newPrice !== reservation.totalPrice && ` (původně ${formatPrice(reservation.totalPrice)})`}
          </span>
          {unchanged && <span className="mt-1 block text-muted">To je váš současný termín.</span>}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" disabled={pending} onClick={close} className="button button-outline">
          Ponechat
        </button>
        <button type="button" disabled={!canSubmit} onClick={() => void change()} className="button button-dark gap-2 disabled:cursor-not-allowed disabled:opacity-70">
          {pending && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
          {pending ? "Měníme…" : "Změnit termín"}
        </button>
      </div>
    </div>
  );
}
