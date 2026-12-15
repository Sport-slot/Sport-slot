import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as VenueReservationsApi from "@/lib/venueReservations";
import { VenueReservations } from "@/components/VenueReservations";
import { ApiError } from "@/lib/api";
import type { VenueSchedule } from "@/lib/venueReservations";

const mocks = vi.hoisted(() => ({ list: vi.fn(), replace: vi.fn(), search: "" }));

vi.mock("@/lib/venueReservations", async (importOriginal) => ({
  ...(await importOriginal<typeof VenueReservationsApi>()),
  listVenueReservations: mocks.list,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace }),
  usePathname: () => "/venues/v1/reservations",
  useSearchParams: () => new URLSearchParams(mocks.search),
}));

function schedule(overrides: Partial<VenueSchedule> = {}): VenueSchedule {
  return {
    venueId: "v1",
    venueName: "Sportcentrum Brno",
    date: "2026-12-20",
    courtList: [
      {
        id: "c1",
        name: "Kurt 1",
        sport: "tenis",
        reservationList: [
          { id: "r1", playerId: "p1", playerName: "Jana Nováková", startAt: "2026-12-20T09:00:00.000Z", endAt: "2026-12-20T11:00:00.000Z", totalPrice: 800, status: "ACTIVE", cancelledAt: null },
          { id: "r2", playerId: "p2", playerName: "Karel Dvořák", startAt: "2026-12-20T13:00:00.000Z", endAt: "2026-12-20T14:00:00.000Z", totalPrice: 400, status: "CANCELLED", cancelledAt: "2026-12-18T10:00:00.000Z" },
        ],
      },
      { id: "c2", name: "Kurt 2", sport: "squash", reservationList: [] },
    ],
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T10:00:00.000Z"));
  mocks.list.mockReset();
  mocks.replace.mockReset();
  mocks.search = "date=2026-12-20";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("VenueReservations", () => {
  it("groups the day's reservations by court with totals", async () => {
    mocks.list.mockResolvedValueOnce(schedule());
    render(<VenueReservations venueId="v1" />);

    const court1 = await screen.findByRole("region", { name: "Kurt 1" });
    expect(mocks.list).toHaveBeenCalledWith("v1", "2026-12-20");
    expect(within(court1).getByText("10:00–12:00")).toBeTruthy();
    expect(within(court1).getByText("Jana Nováková")).toBeTruthy();
    expect(within(court1).queryByText("Karel Dvořák")).toBeNull();
    expect(within(court1).getByText("1 rezervace · 2 h")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Kurt 2" })).getByText("Volno celý den")).toBeTruthy();
    expect(screen.getByText("Tržba").nextElementSibling?.textContent).toMatch(/800/);
    expect(screen.getAllByText("Sportcentrum Brno").length).toBeGreaterThan(0);
  });

  it("shows cancelled reservations only when asked", async () => {
    mocks.list.mockResolvedValueOnce(schedule());
    const user = userEvent.setup();
    render(<VenueReservations venueId="v1" />);

    await user.click(await screen.findByLabelText("Zobrazit zrušené (1)"));

    const court1 = screen.getByRole("region", { name: "Kurt 1" });
    expect(within(court1).getByText("Karel Dvořák")).toBeTruthy();
    expect(within(court1).getByText("Zrušeno")).toBeTruthy();
  });

  it("moves between days through the URL", async () => {
    mocks.list.mockResolvedValue(schedule());
    const user = userEvent.setup();
    render(<VenueReservations venueId="v1" />);
    await screen.findByRole("region", { name: "Kurt 1" });

    await user.click(screen.getByRole("button", { name: "Další den" }));
    expect(mocks.replace).toHaveBeenLastCalledWith("/venues/v1/reservations?date=2026-12-21", { scroll: false });

    await user.click(screen.getByRole("button", { name: "Dnes" }));
    expect(mocks.replace).toHaveBeenLastCalledWith("/venues/v1/reservations", { scroll: false });
  });

  it("falls back to today for a missing or invalid date", async () => {
    mocks.search = "date=2026-02-31";
    mocks.list.mockResolvedValueOnce(schedule({ date: "2026-12-15" }));
    render(<VenueReservations venueId="v1" />);

    await screen.findByRole("region", { name: "Kurt 1" });
    expect(mocks.list).toHaveBeenCalledWith("v1", "2026-12-15");
    expect(screen.queryByRole("button", { name: "Dnes" })).toBeNull();
  });

  it("offers adding a court when the venue has none", async () => {
    mocks.list.mockResolvedValueOnce(schedule({ courtList: [] }));
    render(<VenueReservations venueId="v1" />);

    expect(await screen.findByRole("heading", { name: "Sportoviště zatím nemá kurty" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Přidat kurt" }).getAttribute("href")).toBe("/venues/v1/courts/new");
  });

  it("explains when the manager does not own the venue", async () => {
    mocks.list.mockRejectedValueOnce(new ApiError(403, "reservation/listByVenue/notAuthorized", "K této akci nemáte oprávnění."));
    render(<VenueReservations venueId="v1" />);

    expect(await screen.findByRole("heading", { name: "Rezervace nemůžete zobrazit" })).toBeTruthy();
  });

  it("shows a load error and retries", async () => {
    mocks.list.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(schedule());
    const user = userEvent.setup();
    render(<VenueReservations venueId="v1" />);

    expect((await screen.findByRole("alert")).textContent).toContain("Rezervace se nepodařilo načíst");
    await user.click(screen.getByRole("button", { name: /Zkusit znovu/ }));

    expect(await screen.findByRole("region", { name: "Kurt 1" })).toBeTruthy();
    expect(mocks.list).toHaveBeenCalledTimes(2);
  });
});
