import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./principal/me/route";
import { POST } from "./activation/route";
import { GET as GROUPS } from "./principal-groups/route";
import { PATCH } from "./principal-groups/members/route";
const fetcher = vi.fn();
const id = "11111111-1111-4111-8111-111111111111";
const principal = { principalIdentifier: id, identityIdentifier: id, status: "active", accountPrincipalCount: 1, policies: [] };
const request = (path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) => new NextRequest(`http://127.0.0.1:3675/api/advertisement/${path}`, { method, headers: { host: "127.0.0.1:3675", cookie: "session=test", "accept-language": "ko", ...(method === "GET" ? {} : { origin: "http://127.0.0.1:3675", "x-xsrf-token": "csrf", "content-type": "application/json" }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
beforeEach(() => { vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "http://backend.test"); vi.stubGlobal("fetch", fetcher); fetcher.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("Advertisement BFF", () => {
 it("forwards current-session headers, no-store and cookies even on invalid schemas", async () => {
  fetcher.mockResolvedValue(Response.json({}, { headers: { "set-cookie": "session=rotated; HttpOnly" } }));
  const result = await GET(request("principal/me"));
  expect(result.status).toBe(502); expect(result.headers.get("set-cookie")).toContain("rotated");
  expect(fetcher).toHaveBeenCalledWith("http://backend.test/api/v1/advertisement/principal/me", expect.objectContaining({ cache: "no-store", headers: expect.objectContaining({ Cookie: "session=test", "Accept-Language": "ko" }) }));
 });
 it("returns a validated current snapshot", async () => { fetcher.mockResolvedValue(Response.json(principal)); expect(await (await GET(request("principal/me"))).json()).toEqual(principal); });
 it.each([404, 409, 422, 500])("masks internals while preserving status and public conflict code %s", async status => {
  fetcher.mockResolvedValue(Response.json({ message: "internal SQL", trace: ["secret"], exception: "secret", code: "last_active_manager" }, { status }));
  const result = await GET(request("principal/me")); const body = await result.json();
  expect(result.status).toBe(status); expect(body).not.toHaveProperty("trace"); expect(body).not.toHaveProperty("exception");
  if (status === 500) expect(body.message).not.toContain("SQL");
 });
 it("requires authentication and rejects cross-site and missing-CSRF activation before fetch", async () => {
  expect((await POST(request("activation", "POST", undefined, { cookie: "" }))).status).toBe(401);
  expect((await POST(request("activation", "POST", undefined, { origin: "https://evil.test" }))).status).toBe(403);
  expect((await POST(request("activation", "POST", undefined, { "x-xsrf-token": "" }))).status).toBe(419);
  expect(fetcher).not.toHaveBeenCalled();
 });
 it("accepts actual loopback origin and never forwards caller-selected identity/account", async () => {
  fetcher.mockResolvedValue(Response.json({ principalIdentifier: id, identityIdentifier: id }, { status: 201 }));
  expect((await POST(request("activation", "POST", { accountIdentifier: "foreign" }))).status).toBe(201);
  expect(fetcher).toHaveBeenCalledWith("http://backend.test/api/v1/advertisement/activation", expect.objectContaining({ method: "POST" }));
  expect(fetcher.mock.calls[0][1]).not.toHaveProperty("body");
 });
 it("joins groups and all members (including members in no group)", async () => {
  const member = { principalIdentifier: id, identityIdentifier: id, identityName: "User", email: "u@example.test", status: "suspended" };
  fetcher.mockResolvedValueOnce(Response.json({ principalGroups: [] })).mockResolvedValueOnce(Response.json({ members: [member] }));
  expect(await (await GROUPS(request("principal-groups"))).json()).toEqual({ groups: [], users: [member] });
 });
 it("rejects invalid bulk payloads without backend writes", async () => {
  expect((await PATCH(request("principal-groups/members", "PATCH", { principalGroups: [{ principalGroupIdentifier: "invalid" }] }))).status).toBe(422); expect(fetcher).not.toHaveBeenCalled();
 });
 it("uses save-then-refetch, including status-only summaries with no group scope", async () => {
  fetcher.mockResolvedValueOnce(Response.json({ principalGroups: [], principalStatuses: [{ principalIdentifier: id, status: "suspended" }] }, { headers: { "set-cookie": "session=rotated" } })).mockResolvedValueOnce(Response.json({ principalGroups: [] })).mockResolvedValueOnce(Response.json({ members: [] }));
  const result = await PATCH(request("principal-groups/members", "PATCH", { principalStatuses: [{ principalIdentifier: id, status: "suspended" }] }));
  expect(await result.json()).toEqual({ committed: true, refresh: { ok: true, data: { groups: [], users: [] } } });
  expect(fetcher.mock.calls.map(call => call[0])).toEqual(["http://backend.test/api/v1/advertisement/principal-groups/members", "http://backend.test/api/v1/advertisement/principal-groups", "http://backend.test/api/v1/advertisement/members"]);
  expect(fetcher.mock.calls[1][1].headers.Cookie).toBe("session=rotated");
 });
 it.each([401, 403, 500])("keeps committed writes distinct from refresh failure %s", async status => {
  fetcher.mockResolvedValueOnce(Response.json({ principalGroups: [], principalStatuses: [] })).mockResolvedValueOnce(Response.json({ message: "secret SQL", trace: ["secret"] }, { status, headers: { "set-cookie": "session=refresh" } }));
  const result = await PATCH(request("principal-groups/members", "PATCH", {})); const body = await result.json();
  expect(result.status).toBe(200); expect(body.committed).toBe(true); expect(body.refresh).toMatchObject({ ok: false, status }); expect(body.refresh).not.toHaveProperty("trace"); expect(result.headers.get("set-cookie")).toContain("refresh");
 });
 it("requires a session for lists and rejects unauthenticated, cross-site and missing-CSRF PATCH", async () => {
  expect((await GROUPS(request("principal-groups", "GET", undefined, { cookie: "" }))).status).toBe(401);
  for (const [headers, status] of [[{ cookie: "" }, 401], [{ origin: "https://evil.test" }, 403], [{ "sec-fetch-site": "cross-site" }, 403], [{ "x-xsrf-token": "" }, 419]] as const) {
   expect((await PATCH(request("principal-groups/members", "PATCH", {}, headers))).status).toBe(status);
  }
  expect(fetcher).not.toHaveBeenCalled();
 });
 it("retains cookies on invalid list schemas and snapshots rotating request headers", async () => {
  fetcher.mockResolvedValueOnce(Response.json({ principalGroups: [] }, { headers: { "set-cookie": "session=groups" } })).mockResolvedValueOnce(Response.json({ invalid: true }, { headers: { "set-cookie": "session=members" } }));
  const result = await GROUPS(request("principal-groups?accountIdentifier=foreign"));
  expect(result.status).toBe(502); expect(result.headers.get("set-cookie")).toContain("session=groups"); expect(result.headers.get("set-cookie")).toContain("session=members");
  expect(fetcher.mock.calls[0][0]).toBe("http://backend.test/api/v1/advertisement/principal-groups");
  expect(fetcher.mock.calls[0][1].headers.Cookie).toBe("session=test");
  expect(fetcher.mock.calls[1][1].headers.Cookie).toBe("session=groups");
 });
 it.each(["last_active_manager", "principal_status_change_forbidden"])("preserves public PATCH conflict %s without trace/exception", async code => {
  fetcher.mockResolvedValue(Response.json({ message: "Conflict", code, trace: ["secret"], exception: "secret" }, { status: 409, headers: { "set-cookie": "session=conflict" } }));
  const result = await PATCH(request("principal-groups/members", "PATCH", {}));
  expect(result.status).toBe(409); expect(await result.json()).toEqual({ message: "Conflict", code }); expect(result.headers.get("set-cookie")).toContain("conflict");
 });
 it("masks PATCH 5xx internals and keeps schema failure after successful PATCH committed", async () => {
  fetcher.mockResolvedValueOnce(Response.json({ message: "secret SQL", trace: ["secret"] }, { status: 500 }));
  expect(JSON.stringify(await (await PATCH(request("principal-groups/members", "PATCH", {}))).json())).not.toContain("secret");
  fetcher.mockResolvedValueOnce(Response.json({ invalid: true }, { headers: { "set-cookie": "session=committed" } }));
  const result = await PATCH(request("principal-groups/members", "PATCH", {}));
  expect(await result.json()).toMatchObject({ committed: true, refresh: { ok: false, kind: "schema", status: 502 } });
  expect(result.headers.get("set-cookie")).toContain("committed");
 });
});
