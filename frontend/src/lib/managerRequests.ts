import {
  ApiError,
  apiBaseUrl,
  apiFetch,
  authHeaders,
  getCurrentUser,
  toApiError,
  type UuAppErrorMap,
} from "@/lib/api";

export const maxRequestMessageLength = 1000;

export type ManagerRequestStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ManagerRequestDecision = "approve" | "reject";

export type ManagerRequest = {
  id: string;
  userId: string;
  message: string | null;
  status: ManagerRequestStatus;
  decidedById: string | null;
  createdAt: string;
  decidedAt: string | null;
  user?: { id: string; email: string; name: string };
  uuAppErrorMap?: UuAppErrorMap;
};

export async function listManagerRequests(status: ManagerRequestStatus): Promise<ManagerRequest[]> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return listManagerRequestsMock(status);
  }

  const response = await apiFetch(`${apiBaseUrl}/managerRequest/list?${new URLSearchParams({ status })}`, {
    headers: authHeaders(),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  const { itemList } = (await response.json()) as { itemList: ManagerRequest[] };
  return itemList;
}

export async function createManagerRequest(message: string): Promise<ManagerRequest> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return createManagerRequestMock(message);
  }

  const response = await apiFetch(`${apiBaseUrl}/managerRequest/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(message ? { message } : {}),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as ManagerRequest;
}

export async function decideManagerRequest(id: string, decision: ManagerRequestDecision): Promise<ManagerRequest> {
  if (process.env.NEXT_PUBLIC_MOCK_ROLE) {
    return decideManagerRequestMock(id, decision);
  }

  const response = await apiFetch(`${apiBaseUrl}/managerRequest/${decision}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ id }),
  });
  if (!response.ok) {
    throw await toApiError(response);
  }
  return (await response.json()) as ManagerRequest;
}

const dayMs = 24 * 60 * 60 * 1000;
const mockAdminId = "33333333-3333-4333-8333-333333333333";

function mockRequest(
  id: string,
  name: string,
  email: string,
  message: string | null,
  daysAgo: number,
  status: ManagerRequestStatus = "PENDING",
): ManagerRequest {
  const userId = `b0000000-0000-4000-8000-00000000000${id.slice(-1)}`;
  return {
    id,
    userId,
    message,
    status,
    decidedById: status === "PENDING" ? null : mockAdminId,
    createdAt: new Date(Date.now() - daysAgo * dayMs).toISOString(),
    decidedAt: status === "PENDING" ? null : new Date(Date.now() - (daysAgo - 1) * dayMs).toISOString(),
    user: { id: userId, email, name },
  };
}

const mockRequests: ManagerRequest[] = [
  mockRequest(
    "c0000000-0000-4000-8000-000000000001",
    "Jana Nováková",
    "jana.novakova@example.com",
    "Provozuji dva squashové kurty v Brně a chtěl bych je nabízet přes SportSlot.",
    2,
  ),
  mockRequest("c0000000-0000-4000-8000-000000000002", "Karel Dvořák", "karel.dvorak@example.com", null, 1),
  mockRequest(
    "c0000000-0000-4000-8000-000000000003",
    "Eva Malá",
    "eva.mala@example.com",
    "Spravuji tenisové kurty v Olomouci.",
    10,
    "APPROVED",
  ),
];

async function listManagerRequestsMock(status: ManagerRequestStatus): Promise<ManagerRequest[]> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, 400);
  await promise;
  return mockRequests
    .filter((request) => request.status === status)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((request) => ({ ...request }));
}

async function createManagerRequestMock(message: string): Promise<ManagerRequest> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, 400);
  await promise;
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiError(401, "managerRequest/create/notAuthenticated", "Uživatel není přihlášen.");
  }
  if (mockRequests.some((request) => request.userId === user.id && request.status === "PENDING")) {
    throw new ApiError(409, "managerRequest/create/managerRequestAlreadyPending", "Žádost už čeká na vyřízení.");
  }
  const request: ManagerRequest = {
    id: crypto.randomUUID(),
    userId: user.id,
    message: message || null,
    status: "PENDING",
    decidedById: null,
    createdAt: new Date().toISOString(),
    decidedAt: null,
    user: { id: user.id, email: user.email, name: user.name },
  };
  mockRequests.push(request);
  return { ...request, user: undefined, uuAppErrorMap: {} };
}

async function decideManagerRequestMock(id: string, decision: ManagerRequestDecision): Promise<ManagerRequest> {
  const { promise, resolve } = Promise.withResolvers<void>();
  setTimeout(resolve, 400);
  await promise;
  const request = mockRequests.find((r) => r.id === id);
  if (!request) {
    throw new ApiError(404, `managerRequest/${decision}/managerRequestDoesNotExist`, "Žádost nenalezena.");
  }
  if (request.status !== "PENDING") {
    throw new ApiError(409, `managerRequest/${decision}/managerRequestAlreadyDecided`, "Žádost už byla vyřízena.");
  }
  request.status = decision === "approve" ? "APPROVED" : "REJECTED";
  request.decidedAt = new Date().toISOString();
  request.decidedById = mockAdminId;
  return { ...request, user: undefined, uuAppErrorMap: {} };
}
