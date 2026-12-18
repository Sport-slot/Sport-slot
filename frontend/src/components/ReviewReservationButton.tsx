"use client";

import { useRef, useState, type FormEvent } from "react";
import { CircleNotch, Star, WarningCircle } from "@phosphor-icons/react";
import { ApiError } from "@/lib/api";
import { createReview, maxCommentLength } from "@/lib/reviews";
import type { Reservation } from "@/lib/reservations";
import { ModalShell } from "@/components/ModalShell";
import { FieldError, inputClass, labelClass } from "@/components/form/fields";

const ratings = [1, 2, 3, 4, 5] as const;
const ratingLabels = ["Špatné", "Nic moc", "Ucházející", "Dobré", "Výborné"];

export type ReviewedResult = { rating: number | null };

export function ReviewReservationButton({
  reservation,
  venueLabel,
  courtLabel,
  dateLabel,
  timeLabel,
  onReviewed,
}: {
  reservation: Reservation;
  venueLabel: string;
  courtLabel: string;
  dateLabel: string;
  timeLabel: string;
  onReviewed: (result: ReviewedResult) => void;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const reviewedRef = useRef(false);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ohodnotit sportoviště: ${venueLabel}, ${courtLabel}, ${dateLabel}, ${timeLabel}`}
        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-line px-4 text-sm font-semibold text-foreground transition-colors hover:border-foreground hover:bg-surface"
      >
        <Star size={16} aria-hidden="true" /> Ohodnotit
      </button>

      {open && (
        <ModalShell
          titleId={`review-title-${reservation.id}`}
          pending={pending}
          onClose={() => {
            setOpen(false);
            if (!reviewedRef.current) triggerRef.current?.focus();
          }}
        >
          {(close) => (
            <ReviewForm
              reservation={reservation}
              venueLabel={venueLabel}
              courtLabel={courtLabel}
              dateLabel={dateLabel}
              timeLabel={timeLabel}
              pending={pending}
              setPending={setPending}
              onReviewed={(result) => {
                reviewedRef.current = true;
                onReviewed(result);
              }}
              close={close}
            />
          )}
        </ModalShell>
      )}
    </>
  );
}

function ReviewForm({
  reservation,
  venueLabel,
  courtLabel,
  dateLabel,
  timeLabel,
  pending,
  setPending,
  onReviewed,
  close,
}: {
  reservation: Reservation;
  venueLabel: string;
  courtLabel: string;
  dateLabel: string;
  timeLabel: string;
  pending: boolean;
  setPending: (pending: boolean) => void;
  onReviewed: (result: ReviewedResult) => void;
  close: () => void;
}) {
  const [rating, setRating] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const firstStarRef = useRef<HTMLInputElement>(null);

  const id = reservation.id;
  const trimmed = comment.trim();
  const shown = hovered ?? rating;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || blocked) return;
    if (rating === null) {
      setRatingError("Vyberte počet hvězdiček od 1 do 5.");
      firstStarRef.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      const review = await createReview({ reservationId: id, rating, ...(trimmed ? { comment: trimmed } : {}) });
      onReviewed({ rating: review.rating });
      close();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code.endsWith("reviewAlreadyExists")) {
        onReviewed({ rating: null });
        close();
      } else if (caught instanceof ApiError && (caught.status === 403 || caught.status === 404 || caught.status === 409 || caught.code.endsWith("reservationNotFinished"))) {
        setError(caught.message);
        setBlocked(true);
      } else if (caught instanceof ApiError && caught.status < 500) {
        setError(caught.message);
      } else {
        setError("Hodnocení se nepodařilo uložit. Zkontrolujte připojení a zkuste to znovu.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="p-6 sm:p-7">
      <span className="flex size-11 items-center justify-center rounded-xl bg-ball text-brand-900">
        <Star size={22} weight="fill" aria-hidden="true" />
      </span>
      <h2 id={`review-title-${id}`} className="mt-4 font-display text-xl font-semibold">Ohodnotit sportoviště</h2>
      <ul className="mt-3 grid gap-1 text-sm leading-relaxed text-muted">
        <li className="font-semibold text-foreground">{venueLabel} · {courtLabel}</li>
        <li>{dateLabel}, {timeLabel}</li>
      </ul>

      <fieldset className="mt-6" aria-describedby={ratingError ? `review-rating-error-${id}` : undefined}>
        <legend className={labelClass}>Jak se vám hrálo?</legend>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="-ml-1.5 flex" onMouseLeave={() => setHovered(null)}>
            {ratings.map((value) => (
              <label
                key={value}
                onMouseEnter={() => !pending && setHovered(value)}
                className="flex size-11 cursor-pointer items-center justify-center rounded-xl text-amber-500 transition-transform duration-150 hover:scale-110 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brand-500/40"
              >
                <input
                  ref={value === 1 ? firstStarRef : undefined}
                  type="radio"
                  name={`review-rating-${id}`}
                  value={value}
                  checked={rating === value}
                  disabled={pending}
                  aria-label={`${value} z 5 – ${ratingLabels[value - 1]}`}
                  onChange={() => {
                    setRating(value);
                    setRatingError(null);
                  }}
                  className="sr-only"
                />
                <Star size={30} weight={shown !== null && value <= shown ? "fill" : "regular"} aria-hidden="true" />
              </label>
            ))}
          </div>
          <span aria-hidden="true" className={`text-sm font-medium ${shown === null ? "text-muted" : "text-foreground"}`}>
            {shown === null ? "Vyberte hodnocení" : ratingLabels[shown - 1]}
          </span>
        </div>
        <div className="mt-2">
          <FieldError id={`review-rating-error-${id}`}>{ratingError}</FieldError>
        </div>
      </fieldset>

      <div className="mt-5 grid gap-2">
        <label htmlFor={`review-comment-${id}`} className={labelClass}>
          Komentář <span className="font-normal text-muted">(nepovinné)</span>
        </label>
        <textarea
          id={`review-comment-${id}`}
          rows={4}
          value={comment}
          disabled={pending}
          maxLength={maxCommentLength}
          aria-describedby={`review-comment-count-${id}`}
          onChange={(event) => setComment(event.target.value)}
          placeholder="Co se vám líbilo, co by šlo zlepšit?"
          className={`${inputClass} resize-y`}
        />
        <p id={`review-comment-count-${id}`} className="text-right text-xs text-muted">
          {comment.length} / {maxCommentLength}
        </p>
      </div>

      <p className="mt-2 text-xs text-muted">Hodnocení se po odeslání už nedá změnit ani smazat.</p>

      {error && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950/40 dark:text-red-300">
          <WarningCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{error}
        </p>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" disabled={pending} onClick={close} className="button button-outline">
          Zpět
        </button>
        <button type="submit" disabled={pending || blocked} className="button button-dark gap-2 disabled:cursor-not-allowed disabled:opacity-70">
          {pending && <CircleNotch size={17} className="animate-spin" aria-hidden="true" />}
          {pending ? "Odesílám…" : "Odeslat hodnocení"}
        </button>
      </div>
    </form>
  );
}
