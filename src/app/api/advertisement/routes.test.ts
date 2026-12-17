import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "./principal/me/route";
import { POST } from "./activation/route";
const fetcher = vi.fn();
const id = "11111111-1111-4111-8111-111111111111";
const principal = { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [] };
const request = (method = "GET", headers: Record<string, string> = {}) => new NextRequest(`http://127.0.0.1:3749/api/advertisement/${method === "GET" ? "principal/me?accountIdentifier=foreign" : "activation"}`, { method, headers: { host: "127.0.0.1:3749", cookie: "session=test", "accept-language": "ko", ...(method === "GET" ? {} : { origin: "http://127.0.0.1:3749", "x-xsrf-token": "csrf" }), ...headers }, ...(method === "POST" ? { body: JSON.stringify({ accountIdentifier: "foreign", identityIdentifier: "foreign" }) } : {}) });
beforeEach(() => { vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "http://backend.test"); vi.stubGlobal("fetch", fetcher); fetcher.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("Advertisement BFF", () => {
  it.each(["http://backend.test", "http://backend.test/api/v1/advertisement/"])("uses the backend prefix exactly once for %s", async base => {
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", base); fetcher.mockResolvedValue(Response.json(principal));
    const result = await GET(request()); expect(await result.json()).toEqual(principal);
    expect(result.headers.get("cache-control")).toBe("no-store");
    expect(fetcher).toHaveBeenCalledWith("http://backend.test/api/v1/advertisement/principal/me", expect.objectContaining({ cache: "no-store", redirect: "manual", headers: expect.objectContaining({ Cookie: "session=test", "Accept-Language": "ko" }) }));
  });
  it("preserves rotated cookies even on invalid schemas", async () => {
    fetcher.mockResolvedValue(Response.json({}, { headers: { "set-cookie": "session=rotated; HttpOnly" } }));
    const result = await GET(request()); expect(result.status).toBe(502); expect(result.headers.get("set-cookie")).toContain("rotated");
  });
  it.each([401, 403, 404, 409, 422, 429, 500])("masks upstream internals while preserving %s", async status => {
    fetcher.mockResolvedValue(Response.json({ message: "SQL secret", trace: ["secret"], exception: "internal" }, { status, headers: { "set-cookie": "session=rotated" } }));
    const result = await GET(request()); expect(result.status).toBe(status); expect(await result.json()).toEqual({ message: "Advertisement is temporarily unavailable." }); expect(result.headers.get("set-cookie")).toContain("rotated");
  });
  it("requires authentication and rejects cross-site/missing CSRF activation before upstream", async () => {
    expect((await GET(request("GET", { cookie: "" }))).status).toBe(401);
    expect((await POST(request("POST", { cookie: "" }))).status).toBe(401);
    expect((await POST(request("POST", { origin: "https://evil.test" }))).status).toBe(403);
    expect((await POST(request("POST", { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await POST(request("POST", { "x-xsrf-token": "" }))).status).toBe(419);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("accepts actual loopback authority but never forwards caller-selected identity/account", async () => {
    fetcher.mockResolvedValue(Response.json({ principalIdentifier: id, identityIdentifier: id }, { status: 201 }));
    expect((await POST(request("POST"))).status).toBe(201);
    expect(fetcher).toHaveBeenCalledWith("http://backend.test/api/v1/advertisement/activation", expect.objectContaining({ method: "POST", headers: expect.objectContaining({ "X-XSRF-TOKEN": "csrf" }) }));
    expect(fetcher.mock.calls[0][1]).not.toHaveProperty("body");
  });
  it("rejects spoofed forwarded hosts", async () => {
    expect((await POST(request("POST", { origin: "https://evil.test", "x-forwarded-host": "evil.test" }))).status).toBe(403); expect(fetcher).not.toHaveBeenCalled();
  });
  it("fails closed on unconfigured backend, network errors, bad JSON and redirects", async () => {
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", ""); expect((await GET(request())).status).toBe(503); expect(fetcher).not.toHaveBeenCalled();
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "http://backend.test");
    fetcher.mockRejectedValueOnce(new Error("secret")); expect((await GET(request())).status).toBe(502);
    fetcher.mockResolvedValueOnce(new Response("not JSON")); expect((await GET(request())).status).toBe(502);
    fetcher.mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: "https://evil.test" } })); expect((await GET(request())).status).toBe(502);
  });
});
