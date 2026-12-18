import { afterEach, describe, expect, it, vi } from "vitest";
import { canManageAdvertisement, getAdvertisementApiBaseUrl, getAdvertisementPrincipal, activateAdvertisement, fetchAdvertisementGroups, saveAdvertisementGroups } from "./advertisementPrincipal";
afterEach(() => { vi.unstubAllGlobals(); document.cookie = "XSRF-TOKEN=; Max-Age=0; path=/"; });
const principal = { principalIdentifier: "11111111-1111-4111-8111-111111111111", identityIdentifier: "22222222-2222-4222-8222-222222222222", status: "active" as const, accountPrincipalCount: 1, policies: [{ policyIdentifier: "33333333-3333-4333-8333-333333333333", name: "Owner", statements: [{ effect: "allow" as const, actions: ["principal_group_manage" as const], resourceTypes: ["principal_group" as const], condition: null }] }] };
describe("Advertisement gateway", () => {
 it("sends membership and statuses to the same-origin BFF with CSRF and credentials", async () => {
  document.cookie = "XSRF-TOKEN=test-csrf; path=/";
  const fetcher = vi.fn().mockResolvedValue(Response.json({ committed: true, refresh: { ok: true, data: { groups: [], users: [] } } }));
  vi.stubGlobal("fetch", fetcher);
  const payload = { principalGroups: [], principalStatuses: [{ principalIdentifier: principal.principalIdentifier, status: "suspended" as const }] };
  expect(await saveAdvertisementGroups(payload, "Failed")).toEqual({ committed: true, refresh: { ok: true, data: { groups: [], users: [] } } });
  expect(fetcher).toHaveBeenCalledExactlyOnceWith("/api/advertisement/principal-groups/members", expect.objectContaining({ method: "PATCH", credentials: "include", cache: "no-store", headers: expect.objectContaining({ "X-XSRF-TOKEN": "test-csrf" }), body: JSON.stringify(payload) }));
 });
 it.each([401, 403, 409, 500])("preserves save rejection %s without confusing it with a committed write", async status => {
  document.cookie = "XSRF-TOKEN=test-csrf; path=/";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "Rejected", code: "last_active_manager" }, { status })));
  await expect(saveAdvertisementGroups({}, "Failed")).rejects.toMatchObject({ status, code: "last_active_manager" });
 });
 it("never resends committed writes when refresh data is malformed or unavailable", async () => {
  document.cookie = "XSRF-TOKEN=test-csrf; path=/";
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ invalid: true })).mockResolvedValueOnce(Response.json({ committed: true, refresh: { ok: false, status: 403, message: "Forbidden" } }));
  vi.stubGlobal("fetch", fetcher);
  expect(await saveAdvertisementGroups({}, "Failed")).toEqual({ committed: true, refresh: { ok: false, status: 502, message: "Failed" } });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(await saveAdvertisementGroups({}, "Failed")).toEqual({ committed: true, refresh: { ok: false, status: 403, message: "Forbidden" } });
  expect(fetcher).toHaveBeenCalledTimes(2);
 });
 it("normalizes host and full API URLs without losing the backend API prefix", () => {
  for (const base of ["http://backend.test", "http://backend.test/", "http://backend.test/api/v1/advertisement/"]) {
   vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", base);
   expect(getAdvertisementApiBaseUrl()).toBe("http://backend.test/api/v1/advertisement");
  }
  vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "");
  expect(getAdvertisementApiBaseUrl()).toBeNull();
  vi.unstubAllEnvs();
 });
 it("uses generated schemas for the current snapshot and includes session credentials", async () => {
  const fetchAdapter = vi.fn().mockResolvedValue(Response.json(principal));
  expect(await getAdvertisementPrincipal({ fetchAdapter })).toEqual({ status: "available", principal });
  expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/principal/me", expect.objectContaining({ credentials: "include", cache: "no-store" }));
 });
 it("distinguishes unenrolled, stopped, invalid and failed snapshots", async () => {
  expect(await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockResolvedValue(Response.json({}, { status: 404 })) })).toEqual({ status: "missing" });
  expect((await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockResolvedValue(Response.json({ ...principal, status: "forced_stop" })) })).status).toBe("available");
  expect((await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockResolvedValue(Response.json({})) })).status).toBe("error");
  expect((await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockRejectedValue(new Error("secret")) })).status).toBe("error");
 });
 it("enables only on explicit POST without sending account or identity selection", async () => {
  const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ principalIdentifier: principal.principalIdentifier, identityIdentifier: principal.identityIdentifier }));
  expect(await activateAdvertisement({ fetchAdapter })).toEqual({ ok: true });
  expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/activation", expect.objectContaining({ method: "POST", credentials: "include" }));
  expect(fetchAdapter.mock.calls[0][1]).not.toHaveProperty("body");
 });
 it("reports duplicate enrollment for authoritative refetch, not reactivation", async () => {
  expect(await activateAdvertisement({ fetchAdapter: vi.fn().mockResolvedValue(Response.json({}, { status: 409 })) })).toMatchObject({ ok: false, status: 409 });
 });
 it("combines groups with all enrolled members, including ungrouped members", async () => {
  const member = { ...principal, identityName: "User", email: "user@example.test" };
  const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ groups: [], users: [member] }));
  expect(await fetchAdvertisementGroups({ fetchAdapter, fallback: "Failed" })).toMatchObject({ groups: [], users: [{ principalIdentifier: principal.principalIdentifier }] });
 });
 it("evaluates Deny, active status and account conditions without using Wiki permissions", () => {
  expect(canManageAdvertisement(principal, "account")).toBe(true);
  expect(canManageAdvertisement({ ...principal, status: "suspended" }, "account")).toBe(false);
  const statement = principal.policies[0].statements[0];
  expect(canManageAdvertisement({ ...principal, policies: [{ ...principal.policies[0], statements: [statement, { ...statement, effect: "deny" }] }] }, "account")).toBe(false);
  const conditioned = (operator: "eq" | "ne" | "in" | "not_in", value: string | string[]) => ({ ...principal, policies: [{ ...principal.policies[0], statements: [{ ...statement, condition: { clauses: [{ field: "resource:accountId" as const, operator, value }] } }] }] });
  expect(canManageAdvertisement(conditioned("eq", "account"), "account")).toBe(true);
  expect(canManageAdvertisement(conditioned("eq", "other"), "account")).toBe(false);
  expect(canManageAdvertisement(conditioned("eq", ["account"]), "account")).toBe(false);
  expect(canManageAdvertisement(conditioned("ne", ["account"]), "account")).toBe(true);
  expect(canManageAdvertisement(conditioned("eq", "${principal:accountId}"), "account")).toBe(false);
  expect(canManageAdvertisement(conditioned("in", ["account"]), "account")).toBe(true);
  expect(canManageAdvertisement(conditioned("ne", "account"), "account")).toBe(false);
  expect(canManageAdvertisement(conditioned("not_in", ["other"]), "account")).toBe(true);
 });
});
