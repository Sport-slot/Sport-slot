import { render, screen } from "@testing-library/react";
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
    expect(screen.getByText("Zobrazeno 1 z 2 záznamů")).toBeTruthy();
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
});
