import { apiBaseUrl, apiFetch, authHeaders, toApiError, type UuAppErrorMap } from "@/lib/api";
import type { Reservation } from "@/lib/reservations";

export type VenueReservation = Pick<
  Reservation,
  "id" | "playerId" | "playerName" | "startAt" | "endAt" | "totalPrice" | "status" | "cancelledAt"
>;

export type CourtSchedule = {
  id: string;
  name: string;
  sport: string;
  reservationList: VenueReservation[];
};

export type VenueSchedule = {
  venueId: string;
  venueName: string;
  date: string;
  courtList: CourtSchedule[];
  uuAppErrorMap?: UuAppErrorMap;
};

const hourMs = 60 * 60 * 1000;
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export async function listVenueReservations(venueId: string, date: string): Promise<VenueSchedule> {
  const response = await apiFetch(`${apiBaseUrl}/reservation/listByVenue?${new URLSearchParams({ venueId, date })}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as VenueSchedule;
}

export function isIsoDate(value: string | null): value is string {
  if (!value || !isoDatePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function reservationHours(reservation: VenueReservation): number {
  return (new Date(reservation.endAt).getTime() - new Date(reservation.startAt).getTime()) / hourMs;
}

export function summarize(reservations: VenueReservation[]): { count: number; hours: number; revenue: number } {
  const active = reservations.filter((reservation) => reservation.status === "ACTIVE");
  return {
    count: active.length,
    hours: active.reduce((sum, reservation) => sum + reservationHours(reservation), 0),
    revenue: active.reduce((sum, reservation) => sum + reservation.totalPrice, 0),
  };
}
