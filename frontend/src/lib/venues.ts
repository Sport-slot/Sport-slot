import {
  apiBaseUrl,
  apiFetch,
  authHeaders,
  toApiError,
  type DayOfWeek,
  type UuAppErrorMap,
} from "@/lib/api";
import type { VenueUpdateFields } from "@/lib/venueForm";

export const venuePageSize = 12;

export type VenueListItem = {
  id: string;
  name: string;
  city: string;
  imageUrl: string | null;
  sports: string[];
};

export type VenueList = {
  itemList: VenueListItem[];
  pageInfo: { pageIndex: number; pageSize: number; total: number };
  uuAppErrorMap: UuAppErrorMap;
};

export type VenueSearch = {
  city?: string;
  sport?: string;
  pageIndex?: number;
};

export type Court = {
  id: string;
  name: string;
  sport: string;
  surface: string;
  indoor: boolean;
};

export type VenueDetail = {
  id: string;
  name: string;
  address: string;
  city: string;
  description: string | null;
  imageUrl: string | null;
  active: boolean;
  deactivatedAt: string | null;
  isOwner: boolean;
  openingHours: { dayOfWeek: DayOfWeek; openTime: string; closeTime: string }[];
  courts: Court[];
  uuAppErrorMap: UuAppErrorMap;
};

export async function listVenues({
  city,
  sport,
  pageIndex = 0,
}: VenueSearch): Promise<VenueList> {
  const query = new URLSearchParams({
    pageIndex: String(pageIndex),
    pageSize: String(venuePageSize),
  });
  if (city) query.set("city", city);
  if (sport) query.set("sport", sport);

  const response = await apiFetch(`${apiBaseUrl}/venue/list?${query}`);
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as VenueList;
}

export async function getVenue(id: string): Promise<VenueDetail> {
  const response = await apiFetch(
    `${apiBaseUrl}/venue/get?${new URLSearchParams({ id })}`,
    { headers: authHeaders() },
  );
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as VenueDetail;
}

export type VenueUpdateDtoIn = { id: string } & Partial<VenueUpdateFields>;

export async function updateVenue(dtoIn: VenueUpdateDtoIn): Promise<void> {
  const response = await apiFetch(`${apiBaseUrl}/venue/update`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(dtoIn),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
}

export type VenueActiveState = {
  id: string;
  name: string;
  active: boolean;
  deactivatedAt: string | null;
  uuAppErrorMap: UuAppErrorMap;
};

export async function setVenueActive(id: string, active: boolean): Promise<VenueActiveState> {
  const response = await apiFetch(`${apiBaseUrl}/venue/setActive`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ id, active }),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as VenueActiveState;
}

export type MyVenue = {
  id: string;
  name: string;
  city: string;
  imageUrl: string | null;
  active: boolean;
  deactivatedAt: string | null;
  courtCount: number;
  sports: string[];
  createdAt: string;
};

export async function listMyVenues(): Promise<MyVenue[]> {
  const response = await apiFetch(`${apiBaseUrl}/venue/listMine`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  const body = (await response.json()) as { itemList: MyVenue[] };
  return body.itemList;
}
