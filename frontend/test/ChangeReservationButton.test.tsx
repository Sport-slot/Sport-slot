import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Courts from "@/lib/courts";
import type * as PriceRules from "@/lib/priceRules";
import type * as Reservations from "@/lib/reservations";
import { ChangeReservationButton } from "@/components/ChangeReservationButton";
import { ApiError } from "@/lib/api";
import type { CourtAvailability } from "@/lib/courts";
import type { PriceRule } from "@/lib/priceRules";
import type { Reservation } from "@/lib/reservations";

const api = vi.hoisted(() => ({
  getCourtAvailability: vi.fn(),
  listPriceRules: vi.fn(),
  updateReservation: vi.fn(),
}));

vi.mock("@/lib/courts", async (importOriginal) => ({
  ...(await importOriginal<typeof Courts>()),
  getCourtAvailability: api.getCourtAvailability,
}));
vi.mock("@/lib/priceRules", async (importOriginal) => ({
  ...(await importOriginal<typeof PriceRules>()),
  listPriceRules: api.listPriceRules,
}));
vi.mock("@/lib/reservations", async (importOriginal) => ({
  ...(await importOriginal<typeof Reservations>()),
  updateReservation: api.updateReservation,
}));

// A winter date, so Prague is UTC+1 and the labels below match the ISO times whatever the machine's zone is.
const first = Date.UTC(2099, 0, 5, 14);
const hour = 60 * 60 * 1000;
const iso = (hourUtc: number) => new Date(Date.UTC(2099, 0, 5, hourUtc)).toISOString();

const reservation: Reservation = {
  id: "r1",
  courtId: "c1",
  courtName: "Kurt 1",
  venueId: "v1",
  venueName: "Sportcentrum",
  playerId: "p1",
  playerName: "Petr Hráč",
  startAt: iso(16),
  endAt: iso(18),
  totalPrice: 700,
  status: "ACTIVE",
  createdAt: "2098-12-20T10:00:00.000Z",
  cancelledAt: null,
};

// 15:00–22:00 Prague. The player's own 17:00–19:00 is reported as taken, like the backend does.
function availability(): CourtAvailability {
  const free = [true, true, false, false, true, false, true];
  return {
    courtId: "c1",
    venueId: "v1",
    date: "2099-01-05",
    dayOfWeek: 1,
    openTime: "15:00",
    closeTime: "22:00",
    slotList: free.map((isFree, index) => ({
      startTime: `${15 + index}:00`,
      endTime: `${16 + index}:00`,
      startAt: new Date(first + index * hour).toISOString(),
      endAt: new Date(first + (index + 1) * hour).toISOString(),
      free: isFree,
    })),
    uuAppErrorMap: {},
  };
}

const rules: PriceRule[] = [
  { id: "p1", courtId: "c1", dayOfWeek: 1, startTime: "08:00", endTime: "18:00", pricePerHour: 300 },
  { id: "p2", courtId: "c1", dayOfWeek: 1, startTime: "18:00", endTime: "24:00", pricePerHour: 400 },
];

const onChanged = vi.fn();

async function openDialog() {
  const user = userEvent.setup();
  render(
    <ChangeReservationButton
      reservation={reservation}
      venueLabel="Sportcentrum"
      courtLabel="Kurt 1"
      dateLabel="pondělí 5. ledna 2099"
      timeLabel="17:00–19:00"
      onChanged={onChanged}
    />,
  );
  await user.click(screen.getByRole("button", { name: /^Změnit termín: Sportcentrum/ }));
  const dialog = screen.getByRole("dialog", { hidden: true });
  await within(dialog).findByRole("button", { name: /15:00–16:00/, hidden: true });
  return { user, dialog };
}

const slot = (dialog: HTMLElement, label: RegExp) => within(dialog).getByRole("button", { name: label, hidden: true });
const submit = (dialog: HTMLElement) => within(dialog).getByRole("button", { name: "Změnit termín", hidden: true });

beforeEach(() => {
  api.getCourtAvailability.mockReset().mockImplementation(() => Promise.resolve(availability()));
  api.listPriceRules.mockReset().mockResolvedValue(rules);
  api.updateReservation.mockReset();
  onChanged.mockReset();
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

describe("ChangeReservationButton", () => {
  it("loads nothing until opened, then opens on the reservation's own day", async () => {
    render(
      <ChangeReservationButton reservation={reservation} venueLabel="S" courtLabel="K" dateLabel="d" timeLabel="t" onChanged={onChanged} />,
    );
    expect(api.getCourtAvailability).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole("button", { name: /^Změnit termín:/ }));
    await vi.waitFor(() => expect(api.getCourtAvailability).toHaveBeenCalledWith("c1", "2099-01-05"));
    expect(api.listPriceRules).toHaveBeenCalledWith("c1");
  });

  it("offers the current hours as selectable and marks them", async () => {
    const { dialog } = await openDialog();
    expect(slot(dialog, /17:00–18:00/).hasAttribute("disabled")).toBe(false);
    expect(slot(dialog, /18:00–19:00/)).toBeTruthy();
    expect(within(dialog).getAllByText("Současný termín")).toHaveLength(2);
    expect(within(dialog).queryByRole("button", { name: /20:00–21:00/, hidden: true })).toBeNull();
  });

  it("moves a 2 h booking by one hour and sends the new slots' own startAt and endAt", async () => {
    api.updateReservation.mockResolvedValue({ ...reservation, startAt: iso(17), endAt: iso(19), totalPrice: 800 });
    const { user, dialog } = await openDialog();

    await user.click(slot(dialog, /18:00–19:00/));

    expect(within(dialog).getByText(/^Nový termín: pondělí 5\. ledna 2099, 18:00–20:00$/)).toBeTruthy();
    expect(within(dialog).getByText("Nová cena: 800 Kč (původně 700 Kč)", { exact: false })).toBeTruthy();
    await user.click(submit(dialog));

    expect(api.updateReservation).toHaveBeenCalledWith({ id: "r1", startAt: iso(17), endAt: iso(19) });
    expect(onChanged).toHaveBeenCalledWith({ startAt: iso(17), endAt: iso(19), totalPrice: 800 });
    expect(dialog.hasAttribute("open")).toBe(false);
  });

  it("keeps submit disabled while the selection equals the current time", async () => {
    const { user, dialog } = await openDialog();
    expect(submit(dialog).hasAttribute("disabled")).toBe(true);

    await user.click(slot(dialog, /17:00–18:00/));
    expect(submit(dialog).hasAttribute("disabled")).toBe(true);

    await user.click(slot(dialog, /18:00–19:00/));
    expect(submit(dialog).hasAttribute("disabled")).toBe(false);
  });

  it("explains when a start has too few free hours in a row and selects nothing", async () => {
    const { user, dialog } = await openDialog();
    await user.click(slot(dialog, /18:00–19:00/));

    await user.click(slot(dialog, /21:00–22:00/));

    expect(within(dialog).getByText("Od 21:00 nejsou volné 2 h za sebou. Vyberte jiný začátek.")).toBeTruthy();
    expect(within(dialog).queryByText(/^Nový termín:/)).toBeNull();
    expect(submit(dialog).hasAttribute("disabled")).toBe(true);
  });

  it("reloads the day and clears the selection when the slot was taken meanwhile", async () => {
    api.updateReservation.mockRejectedValue(new ApiError(409, "reservation/update/slotNotAvailable", "Obsazeno."));
    const { user, dialog } = await openDialog();
    await user.click(slot(dialog, /18:00–19:00/));
    expect(api.getCourtAvailability).toHaveBeenCalledTimes(1);

    await user.click(submit(dialog));

    expect((await within(dialog).findByRole("alert", { hidden: true })).textContent).toContain("Tenhle termín už není volný. Termíny jsme aktualizovali, vyberte prosím jiný.");
    expect(api.getCourtAvailability).toHaveBeenCalledTimes(2);
    await within(dialog).findByRole("button", { name: /15:00–16:00/, hidden: true });
    expect(within(dialog).queryByText(/^Nový termín:/)).toBeNull();
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("shows the server message and stops offering the change when it is too late", async () => {
    api.updateReservation.mockRejectedValue(new ApiError(400, "reservation/update/changeTooLate", "Termín lze změnit nejpozději 24 hodin předem."));
    const { user, dialog } = await openDialog();
    await user.click(slot(dialog, /18:00–19:00/));
    await user.click(submit(dialog));

    expect((await within(dialog).findByRole("alert", { hidden: true })).textContent).toContain("nejpozději 24 hodin");
    expect(submit(dialog).hasAttribute("disabled")).toBe(true);
  });
});
