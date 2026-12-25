"use client";

import { useEffect, useState } from "react";
import { ArrowClockwise, ChatCircleText, Star, WarningCircle } from "@phosphor-icons/react";
import { listReviewsByVenue, type PublicReview } from "@/lib/reviews";

const dateFormat = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Prague" });
const averageFormat = new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

function reviewCountLabel(count: number): string {
  if (count === 1) return "1 hodnocení";
  return `${count.toLocaleString("cs-CZ")} hodnocení`;
}

function Stars({ rating, size }: { rating: number; size: number }) {
  return (
    <span className="inline-flex gap-0.5 text-amber-500" role="img" aria-label={`${Number.isInteger(rating) ? rating : averageFormat.format(rating)} z 5 hvězdiček`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} weight={n <= Math.round(rating) ? "fill" : "regular"} aria-hidden="true" />
      ))}
    </span>
  );
}

export function VenueReviews({ venueId }: { venueId: string }) {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [total, setTotal] = useState(0);
  const [average, setAverage] = useState<number | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    listReviewsByVenue(venueId, pageIndex)
      .then((dtoOut) => {
        if (cancelled) return;
        setReviews((current) => (pageIndex === 0 ? dtoOut.itemList : [...current.filter(({ id }) => !dtoOut.itemList.some((item) => item.id === id)), ...dtoOut.itemList]));
        setTotal(dtoOut.pageInfo.total);
        if (dtoOut.averageRating !== undefined) setAverage(dtoOut.averageRating);
        setStatus("done");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, [venueId, pageIndex, attempt]);

  const firstLoad = reviews.length === 0;

  return (
    <section aria-labelledby="reviews-title" className="mt-24 md:mt-32">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <h2 id="reviews-title" className="section-heading">Hodnocení</h2>
          <p className="mt-3 max-w-[48ch] text-muted">Hodnotit můžou jen hráči, kteří tu odehráli rezervaci.</p>
        </div>
        {status !== "loading" && total > 0 && average !== null && (
          <div className="flex items-center gap-4">
            <p className="font-display text-5xl leading-none font-semibold tracking-[-.04em] tabular-nums">{averageFormat.format(average)}</p>
            <div className="grid gap-1">
              <Stars rating={average} size={20} />
              <p className="text-sm text-muted">{reviewCountLabel(total)}</p>
            </div>
          </div>
        )}
      </div>

      {status === "loading" && firstLoad && (
        <>
          <p role="status" className="sr-only">Načítám hodnocení…</p>
          <ul aria-hidden="true" className="mt-10 grid gap-4 md:grid-cols-2">
            {[0, 1].map((key) => (
              <li key={key} className="grid gap-3 rounded-2xl border border-line p-6">
                <div className="h-4 w-28 animate-pulse rounded bg-surface" />
                <div className="h-4 w-full animate-pulse rounded bg-surface" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-surface" />
              </li>
            ))}
          </ul>
        </>
      )}

      {status === "error" && firstLoad && (
        <div role="alert" className="mt-10 flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface/60 p-6 sm:flex-row sm:items-center">
          <WarningCircle size={28} aria-hidden="true" className="shrink-0 text-red-700 dark:text-red-400" />
          <p className="flex-1 font-semibold">Hodnocení se nepodařilo načíst.</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="button button-outline gap-2">
            Zkusit znovu <ArrowClockwise size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {status === "done" && total === 0 && (
        <div className="mt-10 flex flex-col items-center rounded-2xl border border-dashed border-line px-6 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface text-muted"><ChatCircleText size={24} aria-hidden="true" /></span>
          <p className="mt-4 font-semibold">Sportoviště zatím nikdo neohodnotil.</p>
          <p className="mt-1 max-w-sm text-sm text-muted">Po odehrané rezervaci ho můžete ohodnotit v Mých rezervacích.</p>
        </div>
      )}

      {!firstLoad && (
        <>
          <ul className="mt-10 grid gap-4 md:grid-cols-2">
            {reviews.map((review) => (
              <li key={review.id} className="rounded-2xl border border-line bg-page p-6">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <Stars rating={review.rating} size={18} />
                  <time dateTime={review.createdAt} className="text-sm text-muted">{dateFormat.format(new Date(review.createdAt))}</time>
                </div>
                {review.comment ? (
                  <p className="mt-3 leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{review.comment}</p>
                ) : (
                  <p className="mt-3 text-sm text-muted">Bez komentáře.</p>
                )}
              </li>
            ))}
          </ul>
          {reviews.length < total && (
            <button
              type="button"
              className="button button-outline mt-8 min-h-11 px-5 py-2"
              disabled={status === "loading"}
              onClick={() => (status === "error" ? setAttempt((n) => n + 1) : setPageIndex((index) => index + 1))}
            >
              {status === "loading" ? "Načítám…" : status === "error" ? "Zkusit znovu" : "Načíst další hodnocení"}
            </button>
          )}
          {status === "error" && <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">Další hodnocení se nepodařilo načíst.</p>}
        </>
      )}
    </section>
  );
}
