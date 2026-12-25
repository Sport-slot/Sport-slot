import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch, authHeaders, clearToken, getAllAuditLogs, getCurrentUser, getToken, onSessionExpired, setToken, toApiError, type AuditLogItem } from "@/lib/api";
import { listVenues } from "@/lib/venues";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  clearToken();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("token handling", () => {
  it("adds a bearer header only when a token is stored", () => {
    expect(authHeaders()).toEqual({});
    setToken("abc");
    expect(authHeaders()).toEqual({ Authorization: "Bearer abc" });
  });
});

describe("toApiError", () => {
  it("reads the first error from uuAppErrorMap", async () => {
    const error = await toApiError(
      jsonResponse({ uuAppErrorMap: { "venue/create/invalidDtoIn": { type: "error", message: "Bad input" } } }, 400),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("venue/create/invalidDtoIn");
    expect(error.message).toBe("Bad input");
  });

  it("falls back to unexpectedError for a body without errors", async () => {
    const error = await toApiError(new Response("oops", { status: 500 }));
    expect(error.code).toBe("unexpectedError");
  });
});

describe("getCurrentUser", () => {
  it("returns null without calling the API when no token is stored", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await getCurrentUser()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the token when the API answers 401", async () => {
    setToken("expired");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({}, 401)));
    expect(await getCurrentUser()).toBeNull();
    expect(authHeaders()).toEqual({});
  });
});

function jwt(payload: Record<string, unknown>) {
  const encode = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
  return `${encode({ alg: "HS256" })}.${encode(payload)}.signature`;
}

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
const anHourAgo = () => Math.floor(Date.now() / 1000) - 3600;

describe("roles of the current user", () => {
  it("leaves out a role the token does not carry yet", async () => {
    setToken(jwt({ exp: inAnHour(), roles: ["PLAYER"] }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse({ id: "u1", name: "Petr", email: "p@example.com", roles: ["PLAYER", "MANAGER"] })));
    expect((await getCurrentUser())?.roles).toEqual(["PLAYER"]);
  });
});

describe("expired session", () => {
  async function run(token: string, status: number) {
    setToken(token);
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, status));
    vi.stubGlobal("fetch", fetchMock);
    const listener = vi.fn();
    const unsubscribe = onSessionExpired(listener);
    const response = await apiFetch("/x", { headers: authHeaders() });
    unsubscribe();
    return { response, listener, headers: new Headers(fetchMock.mock.calls[0][1].headers) };
  }

  it("asks for a new sign-in when the server refuses the token", async () => {
    const { listener } = await run(jwt({ exp: inAnHour() }), 401);
    expect(listener).toHaveBeenCalledWith(true);
    expect(getToken()).toBeNull();
  });

  it("loads public data anonymously with an expired token", async () => {
    const { response, listener, headers } = await run(jwt({ exp: anHourAgo() }), 200);
    expect(response.ok).toBe(true);
    expect(headers.has("Authorization")).toBe(false);
    expect(listener).toHaveBeenCalledWith(false);
    expect(getToken()).toBeNull();
  });

  it("keeps the session on other errors", async () => {
    const { listener } = await run(jwt({ exp: inAnHour() }), 403);
    expect(listener).not.toHaveBeenCalled();
    expect(getToken()).not.toBeNull();
  });
});

describe("listVenues", () => {
  it("sends filters as query parameters", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ itemList: [], pageInfo: {} }));
    vi.stubGlobal("fetch", fetchMock);
    await listVenues({ city: "Praha", sport: "tenis", pageIndex: 2 });
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname.endsWith("/venue/list")).toBe(true);
    expect(Object.fromEntries(url.searchParams)).toEqual({ pageIndex: "2", pageSize: "12", city: "Praha", sport: "tenis" });
  });
});

function auditRecord(index: number): AuditLogItem {
  return {
    id: `log-${index}`,
    userId: null,
    action: "reservation/create",
    entityType: "Reservation",
    entityId: `r-${index}`,
    details: null,
    createdAt: new Date(Date.UTC(2026, 0, 1) + index * 60_000).toISOString(),
  };
}

// Serves /audit/list like the audit service: newest first, offset paging, current total.
function fakeAuditApi(records: AuditLogItem[], afterEachCall?: (records: AuditLogItem[]) => void) {
  return vi.fn(async (input: string) => {
    const query = new URL(input).searchParams;
    const pageIndex = Number(query.get("pageIndex"));
    const pageSize = Number(query.get("pageSize"));
    const itemList = records.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);
    const body = { itemList, pageInfo: { pageIndex, pageSize, total: records.length } };
    afterEachCall?.(records);
    return jsonResponse(body);
  });
}

describe("getAllAuditLogs", () => {
  it("loads the whole history, also past 5000 records", async () => {
    const records = Array.from({ length: 5001 }, (_, index) => auditRecord(5000 - index));
    vi.stubGlobal("fetch", fakeAuditApi(records));

    const all = await getAllAuditLogs();

    expect(all).toHaveLength(5001);
    expect(all.at(-1)?.id).toBe("log-0");
  });

  it("keeps each record once when a new one is written during loading", async () => {
    const records = Array.from({ length: 150 }, (_, index) => auditRecord(149 - index));
    let written = false;
    vi.stubGlobal(
      "fetch",
      fakeAuditApi(records, (current) => {
        if (!written) {
          current.unshift(auditRecord(150));
          written = true;
        }
      }),
    );

    const all = await getAllAuditLogs();
    const ids = all.map((record) => record.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("log-0");
  });
});
