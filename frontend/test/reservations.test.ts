import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, clearToken, setToken } from "@/lib/api";
import { getCourtAvailability } from "@/lib/courts";
import { listPriceRules } from "@/lib/priceRules";
import {
  cancelReservation,
  canCancel,
  canChange,
  formatReservationDate,
  formatTimeRange,
  listMyReservations,
  reservationStatus,
  updateReservation,
  withOwnHoursFree,
  type Reservation,
} from "@/lib/reservations";
import type { CourtAvailability } from "@/lib/courts";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function reservation(overrides: Partial<Reservation> = {}): Reservation {
  return {
    id: "r1",
    courtId: "c1",
    courtName: "Kurt 1",
    venueId: "v1",
    venueName: "Sportcentrum",
    playerId: "p1",
    playerName: "Petr Hráč",
    startAt: "2026-12-01T17:00:00.000Z",
    endAt: "2026-12-01T18:00:00.000Z",
    totalPrice: 350,
    status: "ACTIVE",
    createdAt: "2026-11-20T10:00:00.000Z",
    cancelledAt: null,
    ...overrides,
  };
}

beforeEach(() => {
  clearToken();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("canCancel", () => {
  const start = new Date("2026-12-01T17:00:00.000Z").getTime();
  const hour = 60 * 60 * 1000;

  it("allows cancelling more than 24 h before the start", () => {
    expect(canCancel(reservation(), new Date(start - 24 * hour - 1))).toBe(true);
  });

  it("is already too late exactly 24 h before the start", () => {
    expect(canCancel(reservation(), new Date(start - 24 * hour))).toBe(false);
  });

  it("does not allow cancelling a cancelled reservation", () => {
    expect(canCancel(reservation({ status: "CANCELLED" }), new Date(start - 48 * hour))).toBe(false);
  });
});

describe("formatting", () => {
  it("formats date and time in Europe/Prague regardless of the machine timezone", () => {
    expect(formatReservationDate("2026-11-27T17:00:00.000Z")).toBe("pátek 27. listopadu 2026");
    expect(formatTimeRange("2026-11-27T17:00:00.000Z", "2026-11-27T18:00:00.000Z")).toBe("18:00–19:00");
    expect(formatTimeRange("2026-07-01T16:00:00.000Z", "2026-07-01T17:00:00.000Z")).toBe("18:00–19:00");
  });

  it("uses the Prague calendar day near midnight", () => {
    expect(formatReservationDate("2026-11-27T23:30:00.000Z")).toBe("sobota 28. listopadu 2026");
  });
});

describe("reservationStatus", () => {
  const item = reservation();
  const start = new Date(item.startAt).getTime();

  it("labels the reservation by its state", () => {
    expect(reservationStatus(item, new Date(start - 1000)).label).toBe("Nadcházející");
    expect(reservationStatus(item, new Date(start)).label).toBe("Probíhá");
    expect(reservationStatus(item, new Date(new Date(item.endAt).getTime())).label).toBe("Odehráno");
    expect(reservationStatus(reservation({ status: "CANCELLED" }), new Date(start - 1000)).label).toBe("Zrušeno");
  });
});

describe("listMyReservations", () => {
  it("sends period, paging and the bearer token", async () => {
    setToken("abc");
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ itemList: [], pageInfo: { pageIndex: 1, pageSize: 20, total: 0 }, uuAppErrorMap: {} }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await listMyReservations({ period: "past", pageIndex: 1 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/reservation/listMy?period=past&pageIndex=1&pageSize=20");
    expect(init.headers).toEqual({ Authorization: "Bearer abc" });
  });

  it("throws an ApiError built from the response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ uuAppErrorMap: { "reservation/listMy/notAuthorized": { type: "error", message: "Nemáte oprávnění." } } }, 403)),
    );
    await expect(listMyReservations({ period: "upcoming" })).rejects.toMatchObject({ status: 403, code: "reservation/listMy/notAuthorized" });
  });
});

describe("cancelReservation", () => {
  it("posts the id and returns the cancelled reservation", async () => {
    setToken("abc");
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: "r1", status: "CANCELLED", cancelledAt: "2026-11-26T10:00:00.000Z" }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await cancelReservation("r1");

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/reservation/cancel");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer abc" });
    expect(JSON.parse(init.body)).toEqual({ id: "r1" });
    expect(result.status).toBe("CANCELLED");
  });

  it("keeps the full error key for a too late cancellation", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ uuAppErrorMap: { "reservation/cancel/cancellationTooLate": { type: "error", message: "Příliš pozdě." } } }, 400)),
    );
    await expect(cancelReservation("r1")).rejects.toMatchObject({ status: 400, code: "reservation/cancel/cancellationTooLate", message: "Příliš pozdě." });
  });
});

describe("canChange", () => {
  const start = new Date("2026-12-01T17:00:00.000Z").getTime();
  const hour = 60 * 60 * 1000;

  it("follows the same 24 h rule as cancelling", () => {
    expect(canChange(reservation(), new Date(start - 24 * hour - 1))).toBe(true);
    expect(canChange(reservation(), new Date(start - 24 * hour))).toBe(false);
  });

  it("does not allow changing a cancelled reservation", () => {
    expect(canChange(reservation({ status: "CANCELLED" }), new Date(start - 48 * hour))).toBe(false);
  });
});

describe("withOwnHoursFree", () => {
  function availability(courtId: string): CourtAvailability {
    const slot = (hour: number, free: boolean) => ({
      startTime: `${hour + 1}:00`,
      endTime: `${hour + 2}:00`,
      startAt: `2026-12-01T${hour}:00:00.000Z`,
      endAt: `2026-12-01T${hour + 1}:00:00.000Z`,
      free,
    });
    return {
      courtId,
      venueId: "v1",
      date: "2026-12-01",
      dayOfWeek: 2,
      openTime: "10:00",
      closeTime: "20:00",
      slotList: [slot(15, false), slot(16, false), slot(17, false), slot(18, false), slot(19, true)],
      uuAppErrorMap: {},
    };
  }
  const own = reservation({ startAt: "2026-12-01T16:00:00.000Z", endAt: "2026-12-01T18:00:00.000Z" });

  it("frees only the reservation's own hours on its own court, without mutating the input", () => {
    const input = availability("c1");
    const result = withOwnHoursFree(input, own);
    expect(result.slotList.map((slot) => slot.free)).toEqual([false, true, true, false, true]);
    expect(input.slotList.map((slot) => slot.free)).toEqual([false, false, false, false, true]);
  });

  it("leaves another court untouched", () => {
    const input = availability("c2");
    expect(withOwnHoursFree(input, own)).toBe(input);
  });
});

describe("updateReservation", () => {
  it("posts id, startAt and endAt with the bearer token", async () => {
    setToken("abc");
    const updated = reservation({ startAt: "2026-12-01T18:00:00.000Z", endAt: "2026-12-01T19:00:00.000Z", totalPrice: 400 });
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ...updated, uuAppErrorMap: {} }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await updateReservation({ id: "r1", startAt: updated.startAt, endAt: updated.endAt });

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/reservation/update");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer abc" });
    expect(JSON.parse(init.body)).toEqual({ id: "r1", startAt: updated.startAt, endAt: updated.endAt });
    expect(result.totalPrice).toBe(400);
  });

  it("keeps the full error key when the slot is taken", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ uuAppErrorMap: { "reservation/update/slotNotAvailable": { type: "error", message: "Obsazeno." } } }, 409)),
    );
    const error = await updateReservation({ id: "r1", startAt: "a", endAt: "b" }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409, code: "reservation/update/slotNotAvailable", message: "Obsazeno." });
  });
});

describe("mock mode (NEXT_PUBLIC_MOCK_ROLE)", () => {
  const mockCourt = "00000000-0000-4000-8000-000000302001";
  const upcomingId = "a0000000-0000-4000-8000-000000000001";
  const soonId = "a0000000-0000-4000-8000-000000000002";
  const cancelledId = "a0000000-0000-4000-8000-000000000005";

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_MOCK_ROLE", "player");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("builds whole-hour Prague slots 08:00-22:00 with the right UTC offset on both sides of a DST change", async () => {
    const summer = await getCourtAvailability(mockCourt, "2099-07-01");
    expect(summer.slotList).toHaveLength(14);
    expect(summer.slotList[0]).toMatchObject({ startTime: "08:00", endTime: "09:00", startAt: "2099-07-01T06:00:00.000Z", endAt: "2099-07-01T07:00:00.000Z" });
    const winter = await getCourtAvailability(mockCourt, "2099-01-05");
    expect(winter.slotList[0].startAt).toBe("2099-01-05T07:00:00.000Z");
    const switchDay = await getCourtAvailability(mockCourt, "2026-10-25");
    expect(switchDay.slotList[0].startAt).toBe("2026-10-25T07:00:00.000Z");
    expect(switchDay.dayOfWeek).toBe(7);
  });

  it("prices 08-16 and 16-22 differently, only for the mock courts", async () => {
    const rules = await listPriceRules(mockCourt);
    expect(rules.filter((rule) => rule.dayOfWeek === 3).map((rule) => [rule.startTime, rule.endTime, rule.pricePerHour])).toEqual([
      ["08:00", "16:00", 300],
      ["16:00", "22:00", 400],
    ]);
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ courtId: "real", itemList: [], uuAppErrorMap: {} }));
    vi.stubGlobal("fetch", fetchMock);
    await listPriceRules("real-court");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("moves a reservation and recomputes the price from the mock price list", async () => {
    const moved = await updateReservation({ id: upcomingId, startAt: "2099-07-01T13:00:00.000Z", endAt: "2099-07-01T15:00:00.000Z" });
    // 15:00 Prague is 300 Kč, 16:00 Prague is 400 Kč.
    expect(moved).toMatchObject({ id: upcomingId, startAt: "2099-07-01T13:00:00.000Z", endAt: "2099-07-01T15:00:00.000Z", totalPrice: 700 });
    const day = await getCourtAvailability(mockCourt, "2099-07-01");
    expect(day.slotList.filter((slot) => !slot.free).map((slot) => slot.startTime)).toEqual(["15:00", "16:00"]);
  });

  it("rejects unknown, cancelled, too late and past changes", async () => {
    const dto = { startAt: "2099-08-01T13:00:00.000Z", endAt: "2099-08-01T14:00:00.000Z" };
    await expect(updateReservation({ id: "nope", ...dto })).rejects.toMatchObject({ status: 404, code: "reservation/update/reservationDoesNotExist" });
    await expect(updateReservation({ id: cancelledId, ...dto })).rejects.toMatchObject({ status: 409, code: "reservation/update/reservationNotActive" });
    await expect(updateReservation({ id: soonId, ...dto })).rejects.toMatchObject({ status: 400, code: "reservation/update/changeTooLate" });
    await expect(updateReservation({ id: upcomingId, startAt: "2020-01-01T10:00:00.000Z", endAt: "2020-01-01T11:00:00.000Z" })).rejects.toMatchObject({ code: "reservation/update/reservationInPast" });
  });
});
