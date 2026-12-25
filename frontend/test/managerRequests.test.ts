import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, clearToken } from "@/lib/api";
import { createManagerRequest, decideManagerRequest, listManagerRequests } from "@/lib/managerRequests";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

beforeEach(() => {
  clearToken();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createManagerRequest", () => {
  it("posts the message to the create endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: "id1", status: "PENDING", uuAppErrorMap: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await createManagerRequest("Spravuji kurty");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/managerRequest\/create$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ message: "Spravuji kurty" });
  });

  it("leaves an empty message out", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: "id1", status: "PENDING", uuAppErrorMap: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await createManagerRequest("");

    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({});
  });
});

describe("decideManagerRequest", () => {
  it("posts the request id to the decision endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: "id1", status: "REJECTED", uuAppErrorMap: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await decideManagerRequest("id1", "reject");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/managerRequest\/reject$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ id: "id1" });
  });

  it("turns a 409 into an ApiError with the uuApp code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            uuAppErrorMap: {
              "managerRequest/reject/managerRequestAlreadyDecided": { type: "error", message: "Žádost už byla vyřízena." },
            },
          },
          409,
        ),
      ),
    );

    const error = await decideManagerRequest("id1", "reject").catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe("managerRequest/reject/managerRequestAlreadyDecided");
    expect((error as ApiError).status).toBe(409);
  });
});

describe("listManagerRequests", () => {
  it("requests the given status and returns the item list", async () => {
    const item = { id: "m1", status: "PENDING" };
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ itemList: [item], uuAppErrorMap: {} }));
    vi.stubGlobal("fetch", fetchMock);

    const items = await listManagerRequests("PENDING");

    const [url] = fetchMock.mock.calls[0];
    expect(url).toContain("/managerRequest/list?status=PENDING");
    expect(items).toEqual([item]);
  });
});
