import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Reviews from "@/lib/reviews";
import { ReviewReservationButton } from "@/components/ReviewReservationButton";
import { ApiError } from "@/lib/api";
import { canReview } from "@/lib/reviews";
import type { Reservation } from "@/lib/reservations";

const api = vi.hoisted(() => ({ createReview: vi.fn() }));

vi.mock("@/lib/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof Reviews>()),
  createReview: api.createReview,
}));

const hour = 60 * 60 * 1000;

const reservation: Reservation = {
  id: "r1",
  courtId: "c1",
  courtName: "Kurt 1",
  venueId: "v1",
  venueName: "Sportcentrum",
  playerId: "p1",
  playerName: "Petr Hráč",
  startAt: new Date(Date.now() - 3 * hour).toISOString(),
  endAt: new Date(Date.now() - 2 * hour).toISOString(),
  totalPrice: 350,
  status: "ACTIVE",
  createdAt: "2026-11-20T10:00:00.000Z",
  cancelledAt: null,
};

function renderButton(onReviewed = vi.fn()) {
  render(
    <ReviewReservationButton
      reservation={reservation}
      venueLabel="Sportcentrum"
      courtLabel="Kurt 1"
      dateLabel="pondělí 14. prosince 2026"
      timeLabel="10:00–11:00"
      onReviewed={onReviewed}
    />,
  );
  return onReviewed;
}

async function openDialog() {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /Ohodnotit sportoviště: Sportcentrum/ }));
  return user;
}

beforeEach(() => {
  api.createReview.mockReset();
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

describe("canReview", () => {
  it("allows only an active reservation that has ended", () => {
    const now = new Date();
    expect(canReview(reservation, now)).toBe(true);
    expect(canReview({ ...reservation, status: "CANCELLED" }, now)).toBe(false);
    expect(canReview({ ...reservation, endAt: new Date(now.getTime() + hour).toISOString() }, now)).toBe(false);
  });
});

describe("ReviewReservationButton", () => {
  it("asks for a rating before sending anything", async () => {
    renderButton();
    const user = await openDialog();
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));
    expect(screen.getByText("Vyberte počet hvězdiček od 1 do 5.")).toBeTruthy();
    expect(api.createReview).not.toHaveBeenCalled();
  });

  it("sends the rating with a trimmed comment and reports the result", async () => {
    api.createReview.mockResolvedValue({ id: "rv1", reservationId: "r1", venueId: "v1", playerId: "p1", rating: 4, comment: "Super kurty", createdAt: "" });
    const onReviewed = renderButton();
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: /^4 z 5/ }));
    await user.type(screen.getByRole("textbox", { name: /Komentář/ }), "  Super kurty  ");
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));
    expect(api.createReview).toHaveBeenCalledWith({ reservationId: "r1", rating: 4, comment: "Super kurty" });
    expect(onReviewed).toHaveBeenCalledWith({ rating: 4 });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves out an empty comment", async () => {
    api.createReview.mockResolvedValue({ id: "rv1", reservationId: "r1", venueId: "v1", playerId: "p1", rating: 5, comment: null, createdAt: "" });
    renderButton();
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: /^5 z 5/ }));
    await user.type(screen.getByRole("textbox", { name: /Komentář/ }), "   ");
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));
    expect(api.createReview).toHaveBeenCalledWith({ reservationId: "r1", rating: 5 });
  });

  it("treats an existing review as reviewed", async () => {
    api.createReview.mockRejectedValue(new ApiError(409, "review/create/reviewAlreadyExists", "Tuto rezervaci už jste ohodnotil(a)."));
    const onReviewed = renderButton();
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: /^3 z 5/ }));
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));
    expect(onReviewed).toHaveBeenCalledWith({ rating: null });
  });

  it("shows a final error and stops offering the submit", async () => {
    api.createReview.mockRejectedValue(new ApiError(400, "review/create/reservationNotFinished", "Hodnotit lze až po skončení rezervace."));
    const onReviewed = renderButton();
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: /^2 z 5/ }));
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Hodnotit lze až po skončení rezervace.");
    expect(screen.getByRole("button", { name: "Odeslat hodnocení" })).toHaveProperty("disabled", true);
    expect(onReviewed).not.toHaveBeenCalled();
  });

  it("lets the player retry after a server error", async () => {
    api.createReview.mockRejectedValue(new TypeError("Failed to fetch"));
    renderButton();
    const user = await openDialog();
    await user.click(screen.getByRole("radio", { name: /^5 z 5/ }));
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Hodnocení se nepodařilo uložit.");
    expect(screen.getByRole("button", { name: "Odeslat hodnocení" })).toHaveProperty("disabled", false);
  });
});
