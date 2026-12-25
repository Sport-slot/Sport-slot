import { ApiError, apiBaseUrl, apiFetch, authHeaders, toApiError, type UuAppErrorMap } from "@/lib/api";
import type { Reservation } from "@/lib/reservations";

export const maxCommentLength = 2000;

export type Review = {
  id: string;
  reservationId: string;
  venueId: string;
  playerId: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  uuAppErrorMap?: UuAppErrorMap;
};

export type ReviewCreateDtoIn = {
  reservationId: string;
  rating: number;
  comment?: string;
};

export function canReview(reservation: Pick<Reservation, "status" | "endAt">, now: Date): boolean {
  return reservation.status === "ACTIVE" && now.getTime() >= new Date(reservation.endAt).getTime();
}

export async function createReview(dtoIn: ReviewCreateDtoIn): Promise<Review> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return createReviewMock(dtoIn);
  }

  const response = await apiFetch(`${apiBaseUrl}/review/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(dtoIn),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as Review;
}

const mockReviewedIds = new Set<string>();

async function createReviewMock(dtoIn: ReviewCreateDtoIn): Promise<Review> {
  await new Promise((resolve) => setTimeout(resolve, 400));
  if (mockReviewedIds.has(dtoIn.reservationId)) {
    throw new ApiError(409, "review/create/reviewAlreadyExists", "Tuto rezervaci už jste ohodnotil(a).");
  }
  mockReviewedIds.add(dtoIn.reservationId);
  return {
    id: crypto.randomUUID(),
    reservationId: dtoIn.reservationId,
    venueId: "",
    playerId: "11111111-1111-4111-8111-111111111111",
    rating: dtoIn.rating,
    comment: dtoIn.comment?.trim() || null,
    createdAt: new Date().toISOString(),
    uuAppErrorMap: {},
  };
}

export type PublicReview = Pick<Review, "id" | "venueId" | "rating" | "comment" | "createdAt">;

export type ReviewListByVenueDtoOut = {
  itemList: PublicReview[];
  pageInfo: { pageIndex: number; pageSize: number; total: number };
  averageRating?: number | null;
  uuAppErrorMap?: UuAppErrorMap;
};

export async function listReviewsByVenue(venueId: string, pageIndex = 0): Promise<ReviewListByVenueDtoOut> {
  const response = await apiFetch(`${apiBaseUrl}/review/listByVenue?${new URLSearchParams({ venueId, pageIndex: String(pageIndex) })}`);
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as ReviewListByVenueDtoOut;
}
