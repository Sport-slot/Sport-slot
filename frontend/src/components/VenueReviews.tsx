"use client";

import { useEffect, useState } from "react";
import { Star } from "@phosphor-icons/react";
import { listReviewsByVenue, type PublicReview } from "@/lib/reviews";

const dateFormat = new Intl.DateTimeFormat("cs-CZ", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Prague" });

export function VenueReviews({ venueId }: { venueId: string }) {
  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [total, setTotal] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    listReviewsByVenue(venueId, pageIndex)
      .then((dtoOut) => {
        if (cancelled) return;
        setReviews((current) => (pageIndex === 0 ? dtoOut.itemList : [...current, ...dtoOut.itemList]));
        setTotal(dtoOut.pageInfo.total);
        setStatus("done");
      })
      .catch(() => !cancelled && setStatus("error"));
    return () => { cancelled = true; };
  }, [venueId, pageIndex, attempt]);

  return (
    <section aria-labelledby="reviews-title" className="mt-24 md:mt-32">
      <h2 id="reviews-title" className="section-heading">Hodnocení</h2>
      {status === "error" && reviews.length === 0 ? (
        <p role="alert" className="mt-3 text-muted">
          Hodnocení se nepodařilo načíst.{" "}
          <button type="button" className="underline" onClick={() => setAttempt((n) => n + 1)}>Zkusit znovu</button>
        </p>
      ) : status === "loading" && reviews.length === 0 ? (
        <p className="mt-3 text-muted">Načítám hodnocení…</p>
      ) : total === 0 ? (
        <p className="mt-3 text-muted">Sportoviště zatím nikdo neohodnotil.</p>
      ) : (
        <>
          <p className="mt-3 text-muted">Počet hodnocení: {total}</p>
          <ul className="mt-8 border-t border-line">
            {reviews.map((review) => (
              <li key={review.id} className="border-b border-line py-6">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="inline-flex gap-0.5 text-brand-500" role="img" aria-label={`${review.rating} z 5 hvězdiček`}>
                    {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={18} weight={n <= review.rating ? "fill" : "regular"} aria-hidden="true" />)}
                  </span>
                  <time dateTime={review.createdAt} className="text-sm text-muted">{dateFormat.format(new Date(review.createdAt))}</time>
                </div>
                {review.comment && <p className="mt-3 whitespace-pre-line [overflow-wrap:anywhere]">{review.comment}</p>}
              </li>
            ))}
          </ul>
          {reviews.length < total && (
            <button type="button" className="button button-outline mt-8 min-h-11 px-5 py-2" disabled={status === "loading"} onClick={() => (status === "error" ? setAttempt((n) => n + 1) : setPageIndex((index) => index + 1))}>
              {status === "loading" ? "Načítám…" : status === "error" ? "Zkusit znovu" : "Načíst další hodnocení"}
            </button>
          )}
          {status === "error" && <p role="alert" className="mt-3 text-muted">Další hodnocení se nepodařilo načíst.</p>}
        </>
      )}
    </section>
  );
}
