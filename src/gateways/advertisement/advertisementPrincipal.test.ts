import { describe, expect, it, vi } from "vitest";
import { activateAdvertisement, getAdvertisementPrincipal } from "./advertisementPrincipal";
const id = "11111111-1111-4111-8111-111111111111";
describe("Advertisement gateway", () => {
  it.each([404, 403, 401, 500])("distinguishes missing from failure %s", async status => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({}, { status }));
    expect(await getAdvertisementPrincipal({ fetchAdapter })).toEqual(status === 404 ? { status: "missing" } : { status: "error", httpStatus: status });
    expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/principal/me", expect.objectContaining({ credentials: "include", cache: "no-store" }));
  });
  it.each([{}, { accountPrincipalCount: 2 }])("validates a snapshot with optional count %j", async count => {
    const principal = { principalIdentifier: id, identityIdentifier: id, status: "forced_stop", policies: [], ...count };
    expect(await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockResolvedValue(Response.json(principal)) })).toEqual({ status: "available", principal });
  });
  it.each([{}, null, { status: "unknown" }])("fails closed on invalid snapshot %j", async data => {
    expect(await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockResolvedValue(Response.json(data)) })).toEqual({ status: "error" });
  });
  it("handles network and invalid JSON without treating them as not enrolled", async () => {
    expect(await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockRejectedValue(new Error("network")) })).toEqual({ status: "error" });
    expect(await getAdvertisementPrincipal({ fetchAdapter: vi.fn().mockResolvedValue(new Response("invalid")) })).toEqual({ status: "error" });
  });
  it("posts without account or identity input and validates creation", async () => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ principalIdentifier: id, identityIdentifier: id }, { status: 201 }));
    expect(await activateAdvertisement({ fetchAdapter })).toEqual({ ok: true });
    expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/activation", expect.objectContaining({ method: "POST", credentials: "include" }));
    expect(fetchAdapter.mock.calls[0][1]).not.toHaveProperty("body");
  });
  it.each([403, 409, 500])("retains activation status %s", async status => {
    expect(await activateAdvertisement({ fetchAdapter: vi.fn().mockResolvedValue(Response.json({}, { status })) })).toEqual({ ok: false, status });
  });
  it("rejects malformed activation success", async () => {
    expect(await activateAdvertisement({ fetchAdapter: vi.fn().mockResolvedValue(Response.json({})) })).toEqual({ ok: false, status: 502 });
    expect(await activateAdvertisement({ fetchAdapter: vi.fn().mockRejectedValue(new Error("offline")) })).toEqual({ ok: false, status: 502 });
  });
});
