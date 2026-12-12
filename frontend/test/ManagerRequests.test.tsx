import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as ManagerRequestsApi from "@/lib/managerRequests";
import { ManagerRequests } from "@/components/ManagerRequests";
import { ApiError } from "@/lib/api";
import type { ManagerRequest } from "@/lib/managerRequests";

const api = vi.hoisted(() => ({ list: vi.fn(), decide: vi.fn() }));

vi.mock("@/lib/managerRequests", async (importOriginal) => ({
  ...(await importOriginal<typeof ManagerRequestsApi>()),
  listManagerRequests: api.list,
  decideManagerRequest: api.decide,
}));

function request(overrides: Partial<ManagerRequest> = {}): ManagerRequest {
  return {
    id: "m1",
    userId: "u1",
    message: "Provozuji kurty v Brně.",
    status: "PENDING",
    decidedById: null,
    createdAt: "2026-11-20T10:00:00.000Z",
    decidedAt: null,
    user: { id: "u1", email: "jana@example.com", name: "Jana Nováková" },
    ...overrides,
  };
}

beforeEach(() => {
  api.list.mockReset();
  api.decide.mockReset();
});

describe("ManagerRequests", () => {
  it("approves a pending request after a second click", async () => {
    api.list.mockResolvedValueOnce([request()]);
    api.decide.mockResolvedValueOnce({ ...request(), status: "APPROVED" });
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await user.click(await screen.findByRole("button", { name: "Schválit žádost: Jana Nováková" }));
    await user.click(screen.getByRole("button", { name: "Ano, schválit" }));

    expect(api.decide).toHaveBeenCalledWith("m1", "approve");
    expect(await screen.findByText(/Jana Nováková je nově správce/)).toBeTruthy();
    expect(screen.queryByText("Jana Nováková", { selector: "p.font-semibold" })).toBeNull();
  });

  it("backs out of a reject confirmation and shows a server error without removing the row", async () => {
    api.list.mockResolvedValueOnce([request()]);
    api.decide.mockRejectedValueOnce(
      new ApiError(409, "managerRequest/reject/managerRequestAlreadyDecided", "Žádost už byla vyřízena."),
    );
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await user.click(await screen.findByRole("button", { name: "Zamítnout žádost: Jana Nováková" }));
    await user.click(screen.getByRole("button", { name: "Zpět" }));
    expect(api.decide).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Zamítnout žádost: Jana Nováková" }));
    await user.click(screen.getByRole("button", { name: "Ano, zamítnout" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Žádost už byla vyřízena.");
    expect(screen.getByText("Jana Nováková", { selector: "p.font-semibold" })).toBeTruthy();
  });

  it("loads the requested tab and hides decision buttons for decided requests", async () => {
    api.list.mockResolvedValueOnce([request()]);
    api.list.mockResolvedValueOnce([request({ status: "APPROVED", decidedAt: "2026-11-21T10:00:00.000Z", decidedById: "a1" })]);
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await screen.findByRole("button", { name: "Schválit žádost: Jana Nováková" });
    await user.click(screen.getByRole("button", { name: "Schválené" }));

    expect(api.list).toHaveBeenLastCalledWith("APPROVED");
    expect(await screen.findByText(/Vyřízeno/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Schválit žádost: Jana Nováková" })).toBeNull();
  });
});
