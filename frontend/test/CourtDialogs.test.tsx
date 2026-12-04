import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Courts from "@/lib/courts";
import { CourtDeleteDialog, CourtEditDialog } from "@/components/court-form/CourtDialogs";
import { ApiError } from "@/lib/api";
import type { Court } from "@/lib/venues";

const api = vi.hoisted(() => ({ updateCourt: vi.fn(), deleteCourt: vi.fn() }));

vi.mock("@/lib/courts", async (importOriginal) => ({
  ...(await importOriginal<typeof Courts>()),
  updateCourt: api.updateCourt,
  deleteCourt: api.deleteCourt,
}));

const court: Court = { id: "c1", name: "Kurt 1", sport: "tenis", surface: "Antuka", indoor: false };

beforeEach(() => {
  api.updateCourt.mockReset();
  api.deleteCourt.mockReset();
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});

describe("CourtEditDialog", () => {
  it("opens as a modal and saves the changed court", async () => {
    const onSaved = vi.fn();
    const onClose = vi.fn();
    api.updateCourt.mockResolvedValue({ ...court, name: "Centrkurt", indoor: true });
    const user = userEvent.setup();
    render(<CourtEditDialog court={court} onSaved={onSaved} onClose={onClose} />);

    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(dialog.hasAttribute("open")).toBe(true);
    const name = within(dialog).getByLabelText("Název kurtu");
    await user.clear(name);
    await user.type(name, "Centrkurt");
    await user.click(within(dialog).getByRole("button", { name: "V hale", hidden: true }));
    await user.click(within(dialog).getByRole("button", { name: "Uložit změny", hidden: true }));

    expect(api.updateCourt).toHaveBeenCalledWith({ id: "c1", name: "Centrkurt", sport: "tenis", surface: "Antuka", indoor: true });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: "Centrkurt" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("marks an empty name as wrong and saves once it is filled in", async () => {
    api.updateCourt.mockResolvedValue(court);
    const user = userEvent.setup();
    render(<CourtEditDialog court={court} onSaved={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { hidden: true });
    const name = within(dialog).getByLabelText("Název kurtu");

    await user.clear(name);
    await user.click(within(dialog).getByRole("button", { name: "Uložit změny", hidden: true }));
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByText("Vyplňte název kurtu.").closest("p")?.id).toBe(name.getAttribute("aria-describedby"));
    expect(api.updateCourt).not.toHaveBeenCalled();

    await user.type(name, "Kurt 1");
    expect(name.getAttribute("aria-invalid")).toBe("false");
    await user.click(within(dialog).getByRole("button", { name: "Uložit změny", hidden: true }));
    expect(api.updateCourt).toHaveBeenCalledWith({ id: "c1", name: "Kurt 1", sport: "tenis", surface: "Antuka", indoor: false });
  });

  it("marks an empty surface as wrong and saves once it is filled in", async () => {
    api.updateCourt.mockResolvedValue(court);
    const user = userEvent.setup();
    render(<CourtEditDialog court={court} onSaved={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { hidden: true });
    const surface = within(dialog).getByLabelText("Povrch");

    await user.clear(surface);
    await user.type(surface, "   ");
    await user.click(within(dialog).getByRole("button", { name: "Uložit změny", hidden: true }));
    expect(api.updateCourt).not.toHaveBeenCalled();
    expect(surface.getAttribute("aria-invalid")).toBe("true");
    expect(within(dialog).getByText("Vyplňte povrch kurtu.")).toBeTruthy();

    await user.clear(surface);
    await user.type(surface, "Tartan");
    await user.click(within(dialog).getByRole("button", { name: "Uložit změny", hidden: true }));
    expect(api.updateCourt).toHaveBeenCalledWith({ id: "c1", name: "Kurt 1", sport: "tenis", surface: "Tartan", indoor: false });
  });

  it("shows an API error in the dialog and keeps it open", async () => {
    const onClose = vi.fn();
    api.updateCourt.mockRejectedValue(new ApiError(400, "court/update/invalidDtoIn", "Neplatný povrch."));
    const user = userEvent.setup();
    render(<CourtEditDialog court={court} onSaved={vi.fn()} onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { hidden: true });

    await user.click(within(dialog).getByRole("button", { name: "Uložit změny", hidden: true }));
    expect((await within(dialog).findByRole("alert", { hidden: true })).textContent).toContain("Neplatný povrch.");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("CourtDeleteDialog", () => {
  it("asks for confirmation instead of a browser alert and deletes the court", async () => {
    const onDeleted = vi.fn();
    api.deleteCourt.mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, "confirm");
    const user = userEvent.setup();
    render(<CourtDeleteDialog court={court} onDeleted={onDeleted} onClose={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(within(dialog).getByRole("heading", { name: "Smazat kurt?", hidden: true })).toBeTruthy();
    expect(within(dialog).getByText(/nelze vrátit/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Smazat kurt", hidden: true }));

    expect(api.deleteCourt).toHaveBeenCalledWith("c1");
    expect(onDeleted).toHaveBeenCalledWith("c1");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("keeps the court when the manager backs out", async () => {
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<CourtDeleteDialog court={court} onDeleted={vi.fn()} onClose={onClose} />);

    await user.click(within(screen.getByRole("dialog", { hidden: true })).getByRole("button", { name: "Ponechat", hidden: true }));

    expect(api.deleteCourt).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("shows why the delete failed inside the dialog", async () => {
    api.deleteCourt.mockRejectedValue(new ApiError(403, "court/delete/notAuthorized", "Nemáte oprávnění."));
    const user = userEvent.setup();
    render(<CourtDeleteDialog court={court} onDeleted={vi.fn()} onClose={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { hidden: true });

    await user.click(within(dialog).getByRole("button", { name: "Smazat kurt", hidden: true }));

    expect((await within(dialog).findByRole("alert", { hidden: true })).textContent).toContain("Nemáte oprávnění.");
  });
});
