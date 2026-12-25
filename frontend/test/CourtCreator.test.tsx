import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CourtCreator } from "@/components/court-form/CourtCreator";

const api = vi.hoisted(() => ({ getVenue: vi.fn() }));
vi.mock("@/lib/venues", () => ({ getVenue: api.getVenue }));

it("does not show the form for someone else's venue", async () => {
  api.getVenue.mockResolvedValue({ id: "v1", name: "Cizí areál", isOwner: false, courts: [], openingHours: [] });
  render(<CourtCreator venueId="v1" />);
  expect(await screen.findByRole("heading", { name: "Kurt nemůžete přidat" })).toBeTruthy();
  expect(screen.queryByRole("textbox")).toBeNull();
});
