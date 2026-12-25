import {
  ApiError,
  apiBaseUrl,
  apiFetch,
  authHeaders,
  toApiError,
  type UuAppErrorMap,
} from "@/lib/api";
import type { CourtAvailability, CourtSlot } from "@/lib/courts";
import type { PriceRule } from "@/lib/priceRules";

export const reservationPageSize = 20;

const dayMs = 24 * 60 * 60 * 1000;
const timeZone = "Europe/Prague";

export type ReservationPeriod = "upcoming" | "past";

export type Reservation = {
  id: string;
  courtId: string;
  courtName: string | null;
  venueId: string;
  venueName: string | null;
  playerId: string;
  playerName: string;
  startAt: string;
  endAt: string;
  totalPrice: number;
  status: "ACTIVE" | "CANCELLED";
  createdAt: string;
  cancelledAt: string | null;
  review?: { rating: number } | null;
};

export type ReservationPage = {
  itemList: Reservation[];
  pageInfo: { pageIndex: number; pageSize: number; total: number };
  uuAppErrorMap: UuAppErrorMap;
};

export type CancelledReservation = Omit<Reservation, "courtName" | "venueName"> & {
  uuAppErrorMap?: UuAppErrorMap;
};

export type UpdatedReservation = Omit<Reservation, "cancelledAt"> & {
  uuAppErrorMap?: UuAppErrorMap;
};

export type CreatedReservation = Pick<Reservation, "id" | "courtId" | "startAt" | "endAt" | "totalPrice" | "status">;

export async function listMyReservations({
  period,
  pageIndex = 0,
}: {
  period: ReservationPeriod;
  pageIndex?: number;
}): Promise<ReservationPage> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return listMyReservationsMock(period, pageIndex);
  }

  const query = new URLSearchParams({
    period,
    pageIndex: String(pageIndex),
    pageSize: String(reservationPageSize),
  });
  const response = await apiFetch(`${apiBaseUrl}/reservation/listMy?${query}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as ReservationPage;
}

export async function cancelReservation(id: string): Promise<CancelledReservation> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return cancelReservationMock(id);
  }

  const response = await apiFetch(`${apiBaseUrl}/reservation/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ id }),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as CancelledReservation;
}

export async function updateReservation({
  id,
  startAt,
  endAt,
}: {
  id: string;
  startAt: string;
  endAt: string;
}): Promise<UpdatedReservation> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return updateReservationMock({ id, startAt, endAt });
  }

  const response = await apiFetch(`${apiBaseUrl}/reservation/update`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ id, startAt, endAt }),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as UpdatedReservation;
}

export async function createReservation({
  courtId,
  startAt,
  endAt,
}: {
  courtId: string;
  startAt: string;
  endAt: string;
}): Promise<CreatedReservation> {
  const response = await apiFetch(`${apiBaseUrl}/reservation/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ courtId, startAt, endAt }),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as CreatedReservation;
}

const dateFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatReservationDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

export function formatTimeRange(startAt: string, endAt: string): string {
  return `${timeFormat.format(new Date(startAt))}–${timeFormat.format(new Date(endAt))}`;
}

const deadlineFormat = new Intl.DateTimeFormat("cs-CZ", {
  timeZone,
  weekday: "short",
  day: "numeric",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatCancelDeadline(startAt: string): string {
  return deadlineFormat.format(new Date(new Date(startAt).getTime() - dayMs));
}

export function canCancel(reservation: Reservation, now: Date): boolean {
  return (
    reservation.status === "ACTIVE" &&
    now.getTime() < new Date(reservation.startAt).getTime() - dayMs
  );
}

// The backend applies the same deadline to changing the time as to cancelling.
export function canChange(reservation: Reservation, now: Date): boolean {
  return canCancel(reservation, now);
}

// The reservation's own hours don't block moving it, so they are free for the change picker.
export function withOwnHoursFree(availability: CourtAvailability, reservation: Reservation): CourtAvailability {
  if (availability.courtId !== reservation.courtId) return availability;
  const start = new Date(reservation.startAt).getTime();
  const end = new Date(reservation.endAt).getTime();
  return {
    ...availability,
    slotList: availability.slotList.map((slot) =>
      new Date(slot.startAt).getTime() < end && new Date(slot.endAt).getTime() > start ? { ...slot, free: true } : slot,
    ),
  };
}

export function reservationStatus(
  reservation: Pick<Reservation, "status" | "startAt" | "endAt">,
  now: Date,
): { label: string; className: string } {
  if (reservation.status === "CANCELLED") {
    return { label: "Zrušeno", className: "bg-surface text-muted" };
  }
  const time = now.getTime();
  if (time >= new Date(reservation.endAt).getTime()) {
    return { label: "Odehráno", className: "bg-surface text-muted" };
  }
  if (time >= new Date(reservation.startAt).getTime()) {
    return { label: "Probíhá", className: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-100" };
  }
  return { label: "Nadcházející", className: "bg-ball text-brand-900" };
}

const mockPlayerId = "11111111-1111-4111-8111-111111111111";

function mockReservation(
  id: string,
  venue: [string, string],
  court: [string, string],
  startOffsetMs: number,
  price: number,
  status: Reservation["status"] = "ACTIVE",
): Reservation {
  const hour = 60 * 60 * 1000;
  // Whole hours, like real reservations, so the change picker lines up with the slot grid.
  const startAt = Math.ceil((Date.now() + startOffsetMs) / hour) * hour;
  return {
    id,
    courtId: court[0],
    courtName: court[1],
    venueId: venue[0],
    venueName: venue[1],
    playerId: mockPlayerId,
    playerName: "Petr Hráč",
    startAt: new Date(startAt).toISOString(),
    endAt: new Date(startAt + hour).toISOString(),
    totalPrice: price,
    status,
    createdAt: new Date(Date.now() - 7 * dayMs).toISOString(),
    cancelledAt: status === "CANCELLED" ? new Date(Date.now() - 6 * dayMs).toISOString() : null,
  };
}

const stromovka: [string, string] = ["00000000-0000-4000-8000-000000000102", "Tenisový klub Stromovka"];
const padelArena: [string, string] = ["00000000-0000-4000-8000-000000000103", "Padel Arena Smíchov"];

const mockReservations: Reservation[] = [
  mockReservation("a0000000-0000-4000-8000-000000000001", stromovka, ["00000000-0000-4000-8000-000000302001", "Kurt 1"], 3 * dayMs, 350),
  mockReservation("a0000000-0000-4000-8000-000000000002", padelArena, ["00000000-0000-4000-8000-000000303001", "Padel 1"], 10 * 60 * 60 * 1000, 800),
  mockReservation("a0000000-0000-4000-8000-000000000003", stromovka, ["00000000-0000-4000-8000-000000302004", "Krytý kurt"], -dayMs, 380),
  mockReservation("a0000000-0000-4000-8000-000000000004", padelArena, ["00000000-0000-4000-8000-000000303001", "Padel 1"], -7 * dayMs, 800, "CANCELLED"),
  mockReservation("a0000000-0000-4000-8000-000000000005", stromovka, ["00000000-0000-4000-8000-000000302002", "Kurt 2"], 5 * dayMs, 250, "CANCELLED"),
];

const mockDelay = () => new Promise((resolve) => setTimeout(resolve, 400));

async function listMyReservationsMock(
  period: ReservationPeriod,
  pageIndex: number,
): Promise<ReservationPage> {
  await mockDelay();
  const now = Date.now();
  const matching =
    period === "upcoming"
      ? mockReservations
          .filter((r) => new Date(r.endAt).getTime() > now)
          .sort((a, b) => a.startAt.localeCompare(b.startAt))
      : mockReservations
          .filter((r) => new Date(r.endAt).getTime() <= now)
          .sort((a, b) => b.startAt.localeCompare(a.startAt));
  const start = pageIndex * reservationPageSize;
  return {
    itemList: matching.slice(start, start + reservationPageSize).map((r) => ({ ...r })),
    pageInfo: { pageIndex, pageSize: reservationPageSize, total: matching.length },
    uuAppErrorMap: {},
  };
}

async function cancelReservationMock(id: string): Promise<CancelledReservation> {
  await mockDelay();
  const reservation = mockReservations.find((r) => r.id === id);
  if (!reservation) {
    throw new ApiError(404, "reservation/cancel/reservationDoesNotExist", "Rezervace neexistuje.");
  }
  if (reservation.status === "ACTIVE") {
    if (!canCancel(reservation, new Date())) {
      throw new ApiError(
        400,
        "reservation/cancel/cancellationTooLate",
        "Rezervaci lze zrušit nejpozději 24 hodin před jejím začátkem.",
      );
    }
    reservation.status = "CANCELLED";
    reservation.cancelledAt = new Date().toISOString();
  }
  return {
    id: reservation.id,
    courtId: reservation.courtId,
    venueId: reservation.venueId,
    playerId: reservation.playerId,
    playerName: reservation.playerName,
    startAt: reservation.startAt,
    endAt: reservation.endAt,
    totalPrice: reservation.totalPrice,
    status: reservation.status,
    createdAt: reservation.createdAt,
    cancelledAt: reservation.cancelledAt,
    uuAppErrorMap: {},
  };
}

export function isMockCourt(courtId: string): boolean {
  return mockReservations.some((r) => r.courtId === courtId);
}

const pragueWallFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Prague wall clock of an instant, as if it were UTC (so two of them can be subtracted).
function pragueWallMs(instant: number): number {
  const part = Object.fromEntries(pragueWallFormat.formatToParts(instant).map(({ type, value }) => [type, Number(value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute);
}

function pragueInstant(date: string, hour: number): number {
  const [year, month, day] = date.split("-").map(Number);
  const wanted = Date.UTC(year, month - 1, day, hour);
  let instant = wanted;
  for (let pass = 0; pass < 2; pass++) instant -= pragueWallMs(instant) - wanted;
  return instant;
}

const mockOpenHour = 8;
const mockCloseHour = 22;
const mockSwitchHour = 16;
const mockPrice = { early: 300, late: 400 };

function mockHourPrice(startMs: number): number {
  return new Date(pragueWallMs(startMs)).getUTCHours() < mockSwitchHour ? mockPrice.early : mockPrice.late;
}

export function mockPriceRules(courtId: string): PriceRule[] {
  return ([1, 2, 3, 4, 5, 6, 7] as const).flatMap((dayOfWeek) => [
    { id: `mock-rule-${dayOfWeek}-a`, courtId, dayOfWeek, startTime: "08:00", endTime: "16:00", pricePerHour: mockPrice.early },
    { id: `mock-rule-${dayOfWeek}-b`, courtId, dayOfWeek, startTime: "16:00", endTime: "22:00", pricePerHour: mockPrice.late },
  ]);
}

function overlapsActiveMock(courtId: string, startMs: number, endMs: number, exceptId?: string): boolean {
  return mockReservations.some(
    (r) =>
      r.courtId === courtId &&
      r.id !== exceptId &&
      r.status === "ACTIVE" &&
      new Date(r.startAt).getTime() < endMs &&
      new Date(r.endAt).getTime() > startMs,
  );
}

export async function mockCourtAvailability(courtId: string, date: string): Promise<CourtAvailability> {
  await mockDelay();
  const now = Date.now();
  const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  const slotList: CourtSlot[] = [];
  for (let hour = mockOpenHour; hour < mockCloseHour; hour++) {
    const start = pragueInstant(date, hour);
    const end = pragueInstant(date, hour + 1);
    slotList.push({
      startTime: hh(hour),
      endTime: hh(hour + 1),
      startAt: new Date(start).toISOString(),
      endAt: new Date(end).toISOString(),
      free: start > now && !overlapsActiveMock(courtId, start, end),
    });
  }
  const [year, month, day] = date.split("-").map(Number);
  return {
    courtId,
    venueId: mockReservations.find((r) => r.courtId === courtId)?.venueId ?? "",
    date,
    dayOfWeek: (((new Date(Date.UTC(year, month - 1, day)).getUTCDay() + 6) % 7) + 1) as CourtAvailability["dayOfWeek"],
    openTime: hh(mockOpenHour),
    closeTime: hh(mockCloseHour),
    slotList,
    uuAppErrorMap: {},
  };
}

async function updateReservationMock({
  id,
  startAt,
  endAt,
}: {
  id: string;
  startAt: string;
  endAt: string;
}): Promise<UpdatedReservation> {
  await mockDelay();
  const reservation = mockReservations.find((r) => r.id === id);
  if (!reservation) {
    throw new ApiError(404, "reservation/update/reservationDoesNotExist", "Rezervace neexistuje.");
  }
  if (reservation.status !== "ACTIVE") {
    throw new ApiError(409, "reservation/update/reservationNotActive", "Zrušenou rezervaci nelze změnit.");
  }
  if (!canChange(reservation, new Date())) {
    throw new ApiError(
      400,
      "reservation/update/changeTooLate",
      "Termín rezervace lze změnit nejpozději 24 hodin před jejím začátkem.",
    );
  }
  const start = new Date(startAt).getTime();
  const end = new Date(endAt).getTime();
  if (start <= Date.now()) {
    throw new ApiError(400, "reservation/update/reservationInPast", "Nový termín už začal.");
  }
  if (overlapsActiveMock(reservation.courtId, start, end, id)) {
    throw new ApiError(409, "reservation/update/slotNotAvailable", "Nový termín už je obsazený.");
  }
  let totalPrice = 0;
  for (let hourStart = start; hourStart < end; hourStart += 60 * 60 * 1000) totalPrice += mockHourPrice(hourStart);
  reservation.startAt = new Date(start).toISOString();
  reservation.endAt = new Date(end).toISOString();
  reservation.totalPrice = totalPrice;
  return { ...reservation, uuAppErrorMap: {} };
}
