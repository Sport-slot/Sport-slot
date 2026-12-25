import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as ManagerRequestsApi from "@/lib/managerRequests";
import { ManagerRequestForm } from "@/components/ManagerRequestForm";
import { OwnerCta } from "@/components/OwnerCta";
import { ApiError, type CurrentUser, type Role } from "@/lib/api";

const api = vi.hoisted(() => ({ create: vi.fn() }));
const auth = vi.hoisted(() => ({
  state: { user: null as CurrentUser | null, loading: false, openLogin: vi.fn() },
  logout: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ useAuth: () => auth.state, logout: auth.logout }));
vi.mock("@/lib/managerRequests", async (importOriginal) => ({
  ...(await importOriginal<typeof ManagerRequestsApi>()),
  createManagerRequest: api.create,
}));

function signInAs(...roles: Role[]) {
  auth.state = { user: { id: "u1", name: "Petr Hráč", email: "hrac@example.com", roles }, loading: false, openLogin: vi.fn() };
}

async function send(message = "") {
  const user = userEvent.setup();
  render(<ManagerRequestForm />);
  if (message) await user.type(screen.getByRole("textbox", { name: /Zpráva pro administrátora/ }), message);
  await user.click(screen.getByRole("button", { name: "Odeslat žádost" }));
}

function apiError(status: number, name: string, message = "Chyba") {
  return new ApiError(status, `managerRequest/create/${name}`, message);
}

beforeEach(() => {
  api.create.mockReset();
  auth.logout.mockReset();
  signInAs("PLAYER");
});

describe("ManagerRequestForm", () => {
  it("sends the trimmed message and confirms the request", async () => {
    api.create.mockResolvedValue({ id: "m1" });
    await send("  Spravuji kurty  ");

    expect(api.create).toHaveBeenCalledWith("Spravuji kurty");
    const title = await screen.findByRole("heading", { name: "Žádost je odeslaná" });
    expect(document.activeElement).toBe(title);
    expect(screen.queryByRole("button", { name: "Odeslat žádost" })).toBeNull();
  });

  it("explains that a request is already pending", async () => {
    api.create.mockRejectedValue(apiError(409, "managerRequestAlreadyPending"));
    await send();
    expect(await screen.findByRole("heading", { name: "Vaše žádost už čeká na vyřízení" })).toBeTruthy();
  });

  it("asks a freshly approved manager to sign in again", async () => {
    api.create.mockRejectedValue(apiError(409, "alreadyManager"));
    await send();
    await userEvent.setup().click(await screen.findByRole("button", { name: "Odhlásit se" }));
    expect(auth.logout).toHaveBeenCalledOnce();
  });

  it("opens the login and keeps the message when the session expired", async () => {
    api.create.mockRejectedValue(apiError(401, "notAuthenticated"));
    await send("Ahoj");
    expect((await screen.findByRole("alert")).textContent).toContain("Přihlášení vypršelo");
    expect(auth.state.openLogin).toHaveBeenCalledOnce();
    expect(screen.getByRole<HTMLTextAreaElement>("textbox").value).toBe("Ahoj");
  });

  it("keeps the message after a network error so it can be sent again", async () => {
    api.create.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ id: "m1" });
    await send("Ahoj");
    expect((await screen.findByRole("alert")).textContent).toContain("Zkontrolujte připojení");
    await userEvent.setup().click(screen.getByRole("button", { name: "Odeslat žádost" }));
    expect(await screen.findByRole("heading", { name: "Žádost je odeslaná" })).toBeTruthy();
    expect(api.create).toHaveBeenLastCalledWith("Ahoj");
  });

  it.each([
    [["PLAYER", "MANAGER"], "Přidat sportoviště", "/venues/new"],
    [["PLAYER", "ADMIN"], "Žádosti správců", "/admin/managerRequests"],
  ] as [Role[], string, string][])("shows %s a link instead of the form", (roles, name, href) => {
    signInAs(...roles);
    render(<ManagerRequestForm />);
    expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("OwnerCta", () => {
  it("leads a player to the request and a manager to the new venue", () => {
    const { rerender } = render(<OwnerCta />);
    expect(screen.getByRole("link", { name: "Stát se správcem" }).getAttribute("href")).toBe("/managerRequest");
    signInAs("PLAYER", "MANAGER");
    rerender(<OwnerCta />);
    expect(screen.getByRole("link", { name: "Přidat sportoviště" }).getAttribute("href")).toBe("/venues/new");
  });
});
