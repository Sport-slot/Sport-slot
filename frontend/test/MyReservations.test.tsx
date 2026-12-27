import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MyReservations } from "@/components/MyReservations";
import { ApiError } from "@/lib/api";
import type { Reservation } from "@/lib/reservations";

const reservations = vi.hoisted(() => ({
  listMyReservations: vi.fn(),
  cancelReservation: vi.fn(),
  updateReservation: vi.fn(),
  getCourtAvailability: vi.fn(),
  listPriceRules: vi.fn(),
}));

vi.mock("@/lib/reservations", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/reservations")>()),
  listMyReservations: reservations.listMyReservations,
  cancelReservation: reservations.cancelReservation,
  updateReservation: reservations.updateReservation,
}));
const reviews = vi.hoisted(() => ({ createReview: vi.fn() }));

vi.mock("@/lib/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/reviews")>()),
  createReview: reviews.createReview,
}));
vi.mock("@/lib/courts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/courts")>()),
  getCourtAvailability: reservations.getCourtAvailability,
}));
vi.mock("@/lib/priceRules", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/priceRules")>()),
  listPriceRules: reservations.listPriceRules,
}));

const hour = 60 * 60 * 1000;

function reservation(overrides: Partial<Reservation> & { startInMs?: number } = {}): Reservation {
  const { startInMs = 3 * 24 * hour, ...rest } = overrides;
  const startAt = Date.now() + startInMs;
  return {
    id: "r1",
    courtId: "c1",
    courtName: "Kurt 1",
    venueId: "v1",
    venueName: "Sportcentrum",
    playerId: "p1",
    playerName: "Petr Hráč",
    startAt: new Date(startAt).toISOString(),
    endAt: new Date(startAt + hour).toISOString(),
    totalPrice: 350,
    status: "ACTIVE",
    createdAt: "2026-11-20T10:00:00.000Z",
    cancelledAt: null,
    ...rest,
  };
}

function page(itemList: Reservation[], total = itemList.length, pageIndex = 0) {
  return { itemList, pageInfo: { pageIndex, pageSize: 20, total }, uuAppErrorMap: {} };
}

beforeEach(() => {
  reservations.listMyReservations.mockReset();
  reservations.cancelReservation.mockReset();
  reservations.updateReservation.mockReset();
  reservations.getCourtAvailability.mockReset();
  reservations.listPriceRules.mockReset();
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) { this.open = false; };
});

describe("MyReservations", () => {
  it("lists upcoming reservations with venue link, court and price", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation(), reservation({ id: "r2", venueName: null, courtName: null })]));
    render(<MyReservations />);
    expect(await screen.findByRole("link", { name: "Sportcentrum" })).toHaveProperty("href", expect.stringContaining("/venues/v1"));
    expect(screen.getByText("Kurt 1")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sportoviště" }).getAttribute("href")).toBe("/venues/v1");
    expect(screen.getByText("Kurt byl odstraněn")).toBeTruthy();
    expect(screen.getAllByText("Nadcházející", { selector: "span" })).toHaveLength(2);
    expect(reservations.listMyReservations).toHaveBeenCalledWith({ period: "upcoming", pageIndex: 0 });
  });

  it("shows an empty state with a link to venues", async () => {
    reservations.listMyReservations.mockResolvedValue(page([]));
    render(<MyReservations />);
    expect(await screen.findByRole("heading", { name: "Zatím nemáte žádné nadcházející rezervace" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /najít sportoviště/i }).getAttribute("href")).toBe("/venues");
  });

  it("shows the API error and retries", async () => {
    reservations.listMyReservations.mockRejectedValueOnce(new ApiError(403, "notAuthorized", "Nemáte oprávnění.")).mockResolvedValueOnce(page([reservation()]));
    render(<MyReservations />);
    expect((await screen.findByRole("alert")).textContent).toContain("Nemáte oprávnění.");
    await userEvent.setup().click(screen.getByRole("button", { name: /zkusit znovu/i }));
    expect(await screen.findByRole("link", { name: "Sportcentrum" })).toBeTruthy();
    expect(reservations.listMyReservations).toHaveBeenCalledTimes(2);
  });

  it("switches to past reservations and requests period=past", async () => {
    reservations.listMyReservations
      .mockResolvedValueOnce(page([reservation()]))
      .mockResolvedValueOnce(page([reservation({ id: "r9", venueName: "Hala Brno", startInMs: -2 * 24 * hour })]));
    const user = userEvent.setup();
    render(<MyReservations />);
    await screen.findByRole("link", { name: "Sportcentrum" });

    await user.click(screen.getByRole("button", { name: "Proběhlé" }));

    expect(await screen.findByRole("link", { name: "Hala Brno" })).toBeTruthy();
    expect(reservations.listMyReservations).toHaveBeenLastCalledWith({ period: "past", pageIndex: 0 });
    expect(screen.getByText("Odehráno")).toBeTruthy();
  });

  it("offers a review only for played reservations and confirms it on the card", async () => {
    reviews.createReview.mockResolvedValue({ id: "rv1", reservationId: "r9", venueId: "v1", playerId: "p1", rating: 5, comment: null, createdAt: "" });
    reservations.listMyReservations.mockResolvedValueOnce(page([
      reservation({ id: "r9", venueName: "Hala Brno", startInMs: -2 * 24 * hour }),
      reservation({ id: "r8", venueName: "Stará hala", startInMs: -3 * 24 * hour, status: "CANCELLED" }),
    ]));
    const user = userEvent.setup();
    render(<MyReservations />);
    await screen.findByRole("link", { name: "Hala Brno" });

    expect(screen.queryByRole("button", { name: /Ohodnotit sportoviště: Stará hala/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Ohodnotit sportoviště: Hala Brno/ }));
    await user.click(screen.getByRole("radio", { name: /^5 z 5/ }));
    await user.click(screen.getByRole("button", { name: "Odeslat hodnocení" }));

    expect(await screen.findByText(/Děkujeme za hodnocení/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "5 z 5 hvězdiček" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ohodnotit sportoviště/ })).toBeNull();
  });

  it("shows the stored rating instead of the review button after a reload", async () => {
    reservations.listMyReservations.mockResolvedValueOnce(page([
      { ...reservation({ id: "r9", venueName: "Hala Brno", startInMs: -2 * 24 * hour }), review: { rating: 4 } },
    ]));
    render(<MyReservations />);
    await screen.findByRole("link", { name: "Hala Brno" });

    expect(screen.getByText(/Vaše hodnocení/)).toBeTruthy();
    expect(screen.getByRole("img", { name: "4 z 5 hvězdiček" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Ohodnotit sportoviště/ })).toBeNull();
  });

  it("appends the next page", async () => {
    reservations.listMyReservations
      .mockResolvedValueOnce(page([reservation()], 2))
      .mockResolvedValueOnce(page([reservation({ id: "r2", venueName: "Hala Brno" })], 2, 1));
    const user = userEvent.setup();
    render(<MyReservations />);
    await user.click(await screen.findByRole("button", { name: "Načíst další" }));

    expect(await screen.findByRole("link", { name: "Hala Brno" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sportcentrum" })).toBeTruthy();
    expect(reservations.listMyReservations).toHaveBeenLastCalledWith({ period: "upcoming", pageIndex: 1 });
    expect(screen.queryByRole("button", { name: "Načíst další" })).toBeNull();
  });

  it("cancels a reservation after confirmation and keeps the card with a Zrušeno pill", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation()]));
    reservations.cancelReservation.mockResolvedValue({ id: "r1", status: "CANCELLED", cancelledAt: "2026-11-26T10:00:00.000Z" });
    const user = userEvent.setup();
    render(<MyReservations />);

    await user.click(await screen.findByRole("button", { name: /^Zrušit rezervaci:/ }));
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(within(dialog).getByRole("heading", { name: "Zrušit rezervaci?", hidden: true })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Zrušit rezervaci", hidden: true }));

    expect(reservations.cancelReservation).toHaveBeenCalledWith("r1");
    expect(await screen.findByText("Zrušeno")).toBeTruthy();
    expect(screen.getByText("Rezervace byla zrušena.").closest("[role=status]")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sportcentrum" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Zrušit rezervaci:/ })).toBeNull();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("reservation-cancelled-r1"));
  });

  it("ignores a next page that arrives after switching tabs", async () => {
    let resolveNext: (value: ReturnType<typeof page>) => void = () => {};
    reservations.listMyReservations
      .mockResolvedValueOnce(page([reservation()], 2))
      .mockReturnValueOnce(new Promise((resolve) => { resolveNext = resolve; }))
      .mockResolvedValueOnce(page([reservation({ id: "p1", venueName: "Hala Brno", startInMs: -2 * 24 * hour })]));
    const user = userEvent.setup();
    render(<MyReservations />);

    await user.click(await screen.findByRole("button", { name: "Načíst další" }));
    await user.click(screen.getByRole("button", { name: "Proběhlé" }));
    expect(await screen.findByRole("link", { name: "Hala Brno" })).toBeTruthy();

    await act(async () => resolveNext(page([reservation({ id: "r2", venueName: "Stará hala" })], 2, 1)));
    expect(screen.queryByRole("link", { name: "Stará hala" })).toBeNull();
    expect(screen.getByRole("link", { name: "Hala Brno" })).toBeTruthy();
  });

  it("shows the API error inside the dialog when cancelling fails", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation()]));
    reservations.cancelReservation.mockRejectedValue(
      new ApiError(400, "reservation/cancel/cancellationTooLate", "Rezervaci lze zrušit nejpozději 24 hodin před jejím začátkem."),
    );
    const user = userEvent.setup();
    render(<MyReservations />);

    await user.click(await screen.findByRole("button", { name: /^Zrušit rezervaci:/ }));
    await user.click(within(screen.getByRole("dialog", { hidden: true })).getByRole("button", { name: "Zrušit rezervaci", hidden: true }));

    const alert = await screen.findByRole("alert", { hidden: true });
    expect(alert.textContent).toContain("nejpozději 24 hodin");
    expect(screen.queryByText("Zrušeno")).toBeNull();
  });

  it("keeps the cancel action visible but disabled within 24 h of the start and explains why", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation({ startInMs: 10 * hour })]));
    render(<MyReservations />);
    expect(await screen.findByText("Změnit ani zrušit už nejde, lze to nejpozději 24 h před začátkem.")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Zrušit rezervaci:/ })).toHaveProperty("disabled", true);
  });

  it("tells the player until when a reservation can be cancelled", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation({ startInMs: 3 * 24 * hour })]));
    render(<MyReservations />);
    expect(await screen.findByText(/^Změnit nebo zrušit můžete do /)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Zrušit rezervaci:/ })).toHaveProperty("disabled", false);
  });

  it("shows the change action next to cancel for a changeable reservation", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation()]));
    render(<MyReservations />);
    expect(await screen.findByRole("button", { name: /^Změnit termín:/ })).toHaveProperty("disabled", false);
    expect(screen.getByRole("button", { name: /^Zrušit rezervaci:/ })).toBeTruthy();
  });

  it("keeps the change action visible but disabled within 24 h of the start, pointing at the hint", async () => {
    reservations.listMyReservations.mockResolvedValue(page([reservation({ startInMs: 10 * hour })]));
    render(<MyReservations />);
    const button = await screen.findByRole("button", { name: /^Změnit termín:/ });
    expect(button).toHaveProperty("disabled", true);
    const hint = screen.getByText("Změnit ani zrušit už nejde, lze to nejpozději 24 h před začátkem.");
    expect(button.getAttribute("aria-describedby")).toBe(hint.id);
  });

  it("does not offer a change for cancelled reservations or removed courts", async () => {
    reservations.listMyReservations.mockResolvedValue(page([
      reservation({ status: "CANCELLED", cancelledAt: "2026-11-26T10:00:00.000Z" }),
      reservation({ id: "r2", courtName: null }),
    ]));
    render(<MyReservations />);
    await screen.findAllByRole("article");
    expect(screen.queryByRole("button", { name: /^Změnit termín:/ })).toBeNull();
  });

  it("patches the card in place after a successful change and announces it", async () => {
    const start = Date.UTC(2099, 0, 5, 16);
    const startAt = new Date(start).toISOString();
    const endAt = new Date(start + hour).toISOString();
    const movedStart = new Date(start + hour).toISOString();
    const movedEnd = new Date(start + 2 * hour).toISOString();
    reservations.listMyReservations.mockResolvedValue(page([reservation({ startAt, endAt })]));
    reservations.listPriceRules.mockResolvedValue([{ id: "p", courtId: "c1", dayOfWeek: 1, startTime: "00:00", endTime: "24:00", pricePerHour: 400 }]);
    reservations.getCourtAvailability.mockResolvedValue({
      courtId: "c1",
      venueId: "v1",
      date: "2099-01-05",
      dayOfWeek: 1,
      openTime: "17:00",
      closeTime: "19:00",
      slotList: [
        { startTime: "17:00", endTime: "18:00", startAt, endAt, free: false },
        { startTime: "18:00", endTime: "19:00", startAt: movedStart, endAt: movedEnd, free: true },
      ],
      uuAppErrorMap: {},
    });
    reservations.updateReservation.mockResolvedValue({ ...reservation({ startAt: movedStart, endAt: movedEnd, totalPrice: 400 }) });
    // Like a browser, closing the dialog fires "close", which unmounts the change dialog.
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
    const user = userEvent.setup();
    render(<MyReservations />);

    await user.click(await screen.findByRole("button", { name: /^Změnit termín:/ }));
    const dialog = screen.getByRole("dialog", { name: "Změnit termín", hidden: true });
    await user.click(await within(dialog).findByRole("button", { name: /18:00–19:00/, hidden: true }));
    await user.click(within(dialog).getByRole("button", { name: "Změnit termín", hidden: true }));

    expect(reservations.updateReservation).toHaveBeenCalledWith({ id: "r1", startAt: movedStart, endAt: movedEnd });
    expect(await screen.findByText("Termín byl změněn.")).toBeTruthy();
    expect(screen.getByText("Termín byl změněn.").closest("[role=status]")).toBeTruthy();
    // The card and the (closed) cancel dialog both show the details, so look for any match.
    expect(screen.getAllByText("400 Kč").length).toBeGreaterThan(0);
    expect(screen.queryByText("350 Kč")).toBeNull();
    expect(screen.getAllByText("18:00–19:00").length).toBeGreaterThan(0);
    await vi.waitFor(() => expect(document.activeElement?.id).toBe("reservation-changed-r1"));

    // Cancelling the changed reservation replaces the change note.
    reservations.cancelReservation.mockResolvedValue({ id: "r1", status: "CANCELLED", cancelledAt: "2026-11-26T10:00:00.000Z" });
    await user.click(screen.getByRole("button", { name: /^Zrušit rezervaci:/ }));
    const cancelDialog = screen.getByRole("dialog", { name: "Zrušit rezervaci?", hidden: true });
    await user.click(within(cancelDialog).getByRole("button", { name: "Zrušit rezervaci", hidden: true }));
    expect(await screen.findByText("Rezervace byla zrušena.")).toBeTruthy();
    expect(screen.queryByText("Termín byl změněn.")).toBeNull();
  });

  it("reloads the loaded pages after a change so paging does not skip a reservation", async () => {
    const start = Date.UTC(2099, 0, 5, 16);
    const startAt = new Date(start).toISOString();
    const endAt = new Date(start + hour).toISOString();
    const movedStart = new Date(start + hour).toISOString();
    const movedEnd = new Date(start + 2 * hour).toISOString();
    reservations.listMyReservations
      .mockResolvedValueOnce(page([reservation({ startAt, endAt })], 2))
      .mockResolvedValueOnce(page([reservation({ id: "r2", venueName: "Druhá hala" })], 2));
    reservations.listPriceRules.mockResolvedValue([{ id: "p", courtId: "c1", dayOfWeek: 1, startTime: "00:00", endTime: "24:00", pricePerHour: 400 }]);
    reservations.getCourtAvailability.mockResolvedValue({
      courtId: "c1",
      venueId: "v1",
      date: "2099-01-05",
      dayOfWeek: 1,
      openTime: "17:00",
      closeTime: "19:00",
      slotList: [
        { startTime: "17:00", endTime: "18:00", startAt, endAt, free: false },
        { startTime: "18:00", endTime: "19:00", startAt: movedStart, endAt: movedEnd, free: true },
      ],
      uuAppErrorMap: {},
    });
    reservations.updateReservation.mockResolvedValue({ ...reservation({ startAt: movedStart, endAt: movedEnd, totalPrice: 400 }) });
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
    const user = userEvent.setup();
    render(<MyReservations />);

    await user.click(await screen.findByRole("button", { name: /^Změnit termín:/ }));
    const dialog = screen.getByRole("dialog", { name: "Změnit termín", hidden: true });
    await user.click(await within(dialog).findByRole("button", { name: /18:00–19:00/, hidden: true }));
    await user.click(within(dialog).getByRole("button", { name: "Změnit termín", hidden: true }));

    await screen.findByText("Termín byl změněn.");
    expect(await screen.findByText("Druhá hala")).toBeTruthy();
    expect(reservations.listMyReservations).toHaveBeenLastCalledWith({ period: "upcoming", pageIndex: 0 });
    expect(screen.getAllByText("Termín byl změněn.")).toHaveLength(1);
  });
});
