import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginDialog } from "@/components/LoginDialog";
import { RequireRole } from "@/components/RequireRole";
import { apiFetch, authHeaders, clearToken, setToken } from "@/lib/api";
import { AuthProvider, useAuth } from "@/lib/auth";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("@/components/GoogleSignIn", () => ({
  SignInPanel: ({ onSignedIn }: { onSignedIn: () => void }) => {
    const { signIn } = useAuth();
    return (
      <button type="button" onClick={() => { signIn({ token: "fresh", user: player }); onSignedIn(); }}>
        Google
      </button>
    );
  },
}));

const player = { id: "u1", name: "Petr", email: "p@example.com", roles: ["PLAYER" as const] };
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function App() {
  return (
    <AuthProvider>
      <RequireRole>
        <input aria-label="Zpráva" />
      </RequireRole>
      <LoginDialog />
    </AuthProvider>
  );
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  setToken("old");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  clearToken();
});

async function expire() {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond({}, 401)));
  await act(async () => { await apiFetch("/x", { headers: authHeaders() }); });
}

describe("AuthProvider", () => {
  it("lets the user sign in again without losing a filled form", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(player)));
    const user = userEvent.setup();
    render(<App />);
    await user.type(await screen.findByLabelText("Zpráva"), "rozepsáno");

    await expire();
    await user.click(screen.getByRole("button", { name: "Google" }));

    expect((screen.getByLabelText("Zpráva") as HTMLInputElement).value).toBe("rozepsáno");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(authHeaders()).toEqual({ Authorization: "Bearer fresh" });
  });

  it("signs the user out when they close the renewal dialog", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(player)));
    const user = userEvent.setup();
    render(<App />);
    await screen.findByLabelText("Zpráva");

    await expire();
    await user.click(screen.getByRole("button", { name: "Zavřít přihlášení" }));

    expect(screen.queryByLabelText("Zpráva")).toBeNull();
  });

  it("offers a retry instead of a sign-in when the server does not answer", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(respond({}, 503));
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    await act(async () => { await vi.advanceTimersByTimeAsync(11_000); });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    screen.getByRole("heading", { name: "Přihlášení se nepodařilo ověřit" });

    fetchMock.mockResolvedValue(respond(player));
    await act(async () => { screen.getByRole("button", { name: "Zkusit znovu" }).click(); });
    screen.getByLabelText("Zpráva");
  });
});
