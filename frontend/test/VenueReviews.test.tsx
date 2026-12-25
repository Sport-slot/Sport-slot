import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Reviews from "@/lib/reviews";
import { VenueReviews } from "@/components/VenueReviews";

const api = vi.hoisted(() => ({ listReviewsByVenue: vi.fn() }));

vi.mock("@/lib/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof Reviews>()),
  listReviewsByVenue: api.listReviewsByVenue,
}));

const review = (id: string, rating: number, comment: string | null) => ({ id, venueId: "v1", rating, comment, createdAt: "2026-12-14T10:00:00.000Z" });
const page = (itemList: ReturnType<typeof review>[], pageIndex: number, total: number) => ({ itemList, pageInfo: { pageIndex, pageSize: 1, total } });

beforeEach(() => api.listReviewsByVenue.mockReset());

describe("VenueReviews", () => {
  it("shows reviews with rating and comment", async () => {
    api.listReviewsByVenue.mockResolvedValue(page([review("a", 4, "Skvělé kurty")], 0, 1));
    render(<VenueReviews venueId="v1" />);
    await screen.findByText("Skvělé kurty");
    screen.getByRole("img", { name: "4 z 5 hvězdiček" });
    expect(screen.queryByRole("button", { name: "Načíst další hodnocení" })).toBeNull();
  });

  it("summarizes the average rating of all reviews", async () => {
    api.listReviewsByVenue.mockResolvedValue({ ...page([review("a", 5, null)], 0, 12), averageRating: 4.3 });
    render(<VenueReviews venueId="v1" />);
    await screen.findByText("4,3");
    screen.getByRole("img", { name: "4,3 z 5 hvězdiček" });
    screen.getByText("12 hodnocení");
    screen.getByText("Bez komentáře.");
  });

  it("shows empty state", async () => {
    api.listReviewsByVenue.mockResolvedValue(page([], 0, 0));
    render(<VenueReviews venueId="v1" />);
    await screen.findByText("Sportoviště zatím nikdo neohodnotil.");
  });

  it("loads the next page and retries a failed page without skipping it", async () => {
    api.listReviewsByVenue
      .mockResolvedValueOnce(page([review("a", 5, "První")], 0, 2))
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(page([review("b", 3, "Druhé")], 1, 2));
    const user = userEvent.setup();
    render(<VenueReviews venueId="v1" />);
    await user.click(await screen.findByRole("button", { name: "Načíst další hodnocení" }));
    await user.click(await screen.findByRole("button", { name: "Zkusit znovu" }));
    await screen.findByText("Druhé");
    screen.getByText("První");
    expect(api.listReviewsByVenue.mock.calls.map((call) => call[1])).toEqual([0, 1, 1]);
  });

  it("shows a review only once when a new one shifts the pages", async () => {
    api.listReviewsByVenue
      .mockResolvedValueOnce(page([review("a", 5, "První")], 0, 3))
      .mockResolvedValueOnce(page([review("a", 5, "První"), review("b", 3, "Druhé")], 1, 3));
    const user = userEvent.setup();
    render(<VenueReviews venueId="v1" />);
    await user.click(await screen.findByRole("button", { name: "Načíst další hodnocení" }));
    await screen.findByText("Druhé");
    expect(screen.getAllByText("První")).toHaveLength(1);
  });

  it("retries the first page after an error", async () => {
    api.listReviewsByVenue.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(page([review("a", 2, "Ok")], 0, 1));
    const user = userEvent.setup();
    render(<VenueReviews venueId="v1" />);
    await user.click(await screen.findByRole("button", { name: "Zkusit znovu" }));
    await screen.findByText("Ok");
  });
});
