import { render, screen, within } from "@testing-library/react";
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
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

describe("ManagerRequests", () => {
  it("approves a pending request after confirming in a modal", async () => {
    api.list.mockResolvedValueOnce([request()]);
    api.decide.mockResolvedValueOnce({ ...request(), status: "APPROVED" });
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await user.click(await screen.findByRole("button", { name: "Schválit žádost: Jana Nováková" }));
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(within(dialog).getByRole("heading", { name: "Schválit žádost o roli správce?", hidden: true })).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Schválit", hidden: true }));

    expect(api.decide).toHaveBeenCalledWith("m1", "approve");
    expect(await screen.findByText(/Jana Nováková je nově správce/)).toBeTruthy();
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    expect(screen.queryByText("Jana Nováková", { selector: "p.font-semibold" })).toBeNull();
  });

  it("backs out of a reject confirmation without deciding", async () => {
    api.list.mockResolvedValueOnce([request()]);
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await user.click(await screen.findByRole("button", { name: "Zamítnout žádost: Jana Nováková" }));
    await user.click(within(screen.getByRole("dialog", { hidden: true })).getByRole("button", { name: "Zpět", hidden: true }));

    expect(api.decide).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    expect(screen.getByText("Jana Nováková", { selector: "p.font-semibold" })).toBeTruthy();
  });

  it("drops a request another admin already decided and says why", async () => {
    api.list.mockResolvedValueOnce([request()]);
    api.decide.mockRejectedValueOnce(
      new ApiError(409, "managerRequest/reject/managerRequestAlreadyDecided", "Žádost už byla vyřízena."),
    );
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await user.click(await screen.findByRole("button", { name: "Zamítnout žádost: Jana Nováková" }));
    await user.click(within(screen.getByRole("dialog", { hidden: true })).getByRole("button", { name: "Zamítnout", hidden: true }));

    expect((await screen.findByRole("alert")).textContent).toContain("Žádost už byla vyřízena.");
    expect(screen.queryByText("Jana Nováková", { selector: "p.font-semibold" })).toBeNull();
  });

  it("keeps the modal open with the error when the decision fails for another reason", async () => {
    api.list.mockResolvedValueOnce([request()]);
    api.decide.mockRejectedValueOnce(new Error("network"));
    const user = userEvent.setup();
    render(<ManagerRequests />);

    await user.click(await screen.findByRole("button", { name: "Schválit žádost: Jana Nováková" }));
    const dialog = screen.getByRole("dialog", { hidden: true });
    await user.click(within(dialog).getByRole("button", { name: "Schválit", hidden: true }));

    expect((await within(dialog).findByRole("alert", { hidden: true })).textContent).toContain("Žádost se nepodařilo vyřídit");
    expect(dialog.hasAttribute("open")).toBe(true);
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
