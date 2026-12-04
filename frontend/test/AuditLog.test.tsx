import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as Api from "@/lib/api";
import { AuditLog } from "@/components/AuditLog";
import { ApiError, type AuditLogItem } from "@/lib/api";

const api = vi.hoisted(() => ({ getAllAuditLogs: vi.fn() }));

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof Api>()),
  getAllAuditLogs: api.getAllAuditLogs,
}));

function record(overrides: Partial<AuditLogItem>): AuditLogItem {
  return {
    id: "a1",
    userId: "11111111-1111-4111-8111-111111111111",
    action: "reservation/create",
    entityType: "Reservation",
    entityId: "r1",
    details: null,
    createdAt: "2026-11-20T10:00:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  api.getAllAuditLogs.mockReset();
});

describe("AuditLog", () => {
  it("shows an error with a retry", async () => {
    api.getAllAuditLogs.mockRejectedValueOnce(new ApiError(403, "audit/list/notAuthorized", "Nemáte oprávnění."));
    api.getAllAuditLogs.mockResolvedValueOnce([record({})]);
    const user = userEvent.setup();
    render(<AuditLog />);

    expect((await screen.findByRole("alert")).textContent).toContain("Nemáte oprávnění.");
    await user.click(screen.getByRole("button", { name: /Zkusit znovu/ }));
    expect(await screen.findByText("r1")).toBeTruthy();
  });

  it("filters by user even when some records have no user", async () => {
    api.getAllAuditLogs.mockResolvedValue([
      record({ id: "a1", entityId: "r1" }),
      record({ id: "a2", entityId: "r2", userId: null, action: "venue/update" }),
    ]);
    const user = userEvent.setup();
    render(<AuditLog />);

    expect(await screen.findByText("Systém")).toBeTruthy();
    await user.type(screen.getByLabelText("Uživatel"), "1111");
    await user.click(screen.getByRole("button", { name: "Filtrovat" }));

    expect(screen.getByText("r1")).toBeTruthy();
    expect(screen.queryByText("r2")).toBeNull();
    expect(screen.getByText(/^Zobrazeno 1 z 2 záznamů/)).toBeTruthy();
  });

  it("rejects a period that ends before it starts", async () => {
    api.getAllAuditLogs.mockResolvedValue([record({})]);
    const user = userEvent.setup();
    render(<AuditLog />);

    await screen.findByText("r1");
    await user.type(screen.getByLabelText("Od"), "2026-11-25");
    await user.type(screen.getByLabelText("Do"), "2026-11-20");
    await user.click(screen.getByRole("button", { name: "Filtrovat" }));

    expect((await screen.findByRole("alert")).textContent).toContain("Datum „od“");
  });

  it("filters by the Prague day the table shows, whatever the browser time zone", async () => {
    const browserZone = process.env.TZ;
    process.env.TZ = "UTC";
    try {
      api.getAllAuditLogs.mockResolvedValue([
        record({ id: "a1", entityId: "early", createdAt: "2026-12-01T23:30:00.000Z" }),
        record({ id: "a2", entityId: "late", createdAt: "2026-12-02T23:30:00.000Z" }),
      ]);
      const user = userEvent.setup();
      render(<AuditLog />);

      await screen.findByText("early");
      await user.type(screen.getByLabelText("Od"), "2026-12-02");
      await user.type(screen.getByLabelText("Do"), "2026-12-02");
      await user.click(screen.getByRole("button", { name: "Filtrovat" }));

      // 2026-12-01T23:30Z is 2. 12. 00:30 in Prague, 2026-12-02T23:30Z is already 3. 12.
      expect(screen.getByText("early")).toBeTruthy();
      expect(screen.queryByText("late")).toBeNull();
    } finally {
      if (browserZone === undefined) delete process.env.TZ;
      else process.env.TZ = browserZone;
    }
  });

  it("shows readable action labels and expands record details", async () => {
    api.getAllAuditLogs.mockResolvedValue([
      record({ id: "a1", details: { courtId: "c1", totalPrice: 450 } }),
      record({ id: "a2", action: "court/delete", entityType: "Court", entityId: "c9" }),
    ]);
    const user = userEvent.setup();
    render(<AuditLog />);

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Vytvoření rezervace")).toBeTruthy();
    expect(within(table).getByText("Odebrání kurtu")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Detail/ })).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: /Detail/ }));
    expect(screen.getByText("totalPrice")).toBeTruthy();
    expect(screen.getByText("450")).toBeTruthy();
  });

  it("labels venue and court creation and venue activation changes", async () => {
    api.getAllAuditLogs.mockResolvedValue([
      record({ id: "a1", action: "venue/create", entityType: "Venue", entityId: "v1" }),
      record({ id: "a2", action: "court/create", entityType: "Court", entityId: "c1" }),
      record({ id: "a3", action: "venue/setActive", entityType: "Venue", entityId: "v2", details: { name: "Padel", active: false } }),
      record({ id: "a4", action: "venue/setActive", entityType: "Venue", entityId: "v3", details: { name: "Padel", active: true } }),
    ]);
    render(<AuditLog />);

    const table = await screen.findByRole("table");
    expect(within(table).getByText("Vytvoření sportoviště")).toBeTruthy();
    expect(within(table).getByText("Přidání kurtu")).toBeTruthy();
    expect(within(table).getByText("Deaktivace sportoviště")).toBeTruthy();
    expect(within(table).getByText("Aktivace sportoviště")).toBeTruthy();
  });

  it("filters by object type", async () => {
    api.getAllAuditLogs.mockResolvedValue([
      record({ id: "a1", entityId: "r1" }),
      record({ id: "a2", action: "court/delete", entityType: "Court", entityId: "c9" }),
    ]);
    const user = userEvent.setup();
    render(<AuditLog />);

    await screen.findByText("r1");
    await user.selectOptions(screen.getByLabelText("Objekt"), "Court");
    await user.click(screen.getByRole("button", { name: "Filtrovat" }));

    expect(screen.getByText("c9")).toBeTruthy();
    expect(screen.queryByText("r1")).toBeNull();
  });
});
