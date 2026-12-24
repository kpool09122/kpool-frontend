import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./images/route";
import { DELETE, GET as bytes } from "./images/[imageIdentifier]/route";
const id = "11111111-1111-4111-8111-111111111111";
const image = { imageIdentifier: id, imageUrl: `/api/v1/advertisement/images/${id}`, uploadedAt: "2026-12-21T00:00:00Z" };
const fetcher = vi.fn();
const imageLimit = 5 * 1024 * 1024;
const bodyLimit = Math.ceil(imageLimit / 3) * 4 + 1024;
const request = (method = "GET", query = "", body: unknown = { base64EncodedImage: "YWJj", accountIdentifier: "foreign", license: "ignored" }, headers: Record<string, string> = {}) => new NextRequest(`http://127.0.0.1:3758/api/advertisement/images${query}`, { method, headers: { cookie: "session=A", host: "127.0.0.1:3758", origin: "http://127.0.0.1:3758", "x-xsrf-token": "csrf", "accept-language": "ko", "content-type": "application/json", ...headers }, ...(method === "POST" ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}) });
beforeEach(() => { vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "http://backend.test"); vi.stubGlobal("fetch", fetcher); fetcher.mockReset(); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("Advertisement image BFF", () => {
  const context = { params: Promise.resolve({ imageIdentifier: id }) };
  it.each(["http://backend.test", "http://backend.test/api/v1/advertisement/"])("deletes via the real API prefix with no body or caller account: %s", async base => {
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", base);
    fetcher.mockResolvedValue(new Response(null, { status: 204, headers: { "set-cookie": "session=rotated" } }));
    const response = await DELETE(request("DELETE", "?accountIdentifier=foreign"), context);
    expect(response.status).toBe(204); expect(await response.text()).toBe("");
    expect(response.headers.get("cache-control")).toContain("no-store"); expect(response.headers.get("set-cookie")).toContain("rotated");
    expect(fetcher).toHaveBeenCalledWith(`http://backend.test/api/v1/advertisement/images/${id}`, expect.objectContaining({ method: "DELETE", headers: expect.objectContaining({ Cookie: "session=A", "Accept-Language": "ko", "X-XSRF-TOKEN": "csrf" }), cache: "no-store", redirect: "manual" }));
    expect(fetcher.mock.calls[0][1].body).toBeUndefined();
  });
  it("guards delete session, origin, CSRF, identifier and configuration before fetching", async () => {
    for (const [headers, status] of [[{ cookie: "" }, 401], [{ origin: "https://evil.test" }, 403], [{ "sec-fetch-site": "cross-site" }, 403], [{ "x-xsrf-token": "" }, 419]] as const) {
      expect((await DELETE(request("DELETE", "", {}, headers), context)).status).toBe(status);
    }
    expect((await DELETE(request("DELETE"), { params: Promise.resolve({ imageIdentifier: "../foreign" }) })).status).toBe(404);
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", ""); expect((await DELETE(request("DELETE"), context)).status).toBe(503);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([401, 403, 404, 409, 419, 422, 429, 500])("masks delete error %s and preserves cookies", async status => {
    fetcher.mockResolvedValue(Response.json({ code: "image_in_use", message: "SQL secret", trace: ["private"] }, { status, headers: { "set-cookie": "session=rotated" } }));
    const response = await DELETE(request("DELETE"), context);
    expect(response.status).toBe(status); expect(await response.json()).toEqual({ message: "Advertisement is temporarily unavailable." });
    expect(response.headers.get("set-cookie")).toContain("rotated");
  });
  it.each([403, 404, 409, 422, 500, 503])("forwards only public delete detail for %s", async status => {
    const detail = "この画像は削除できません。";
    fetcher.mockResolvedValue(Response.json({ status, detail, message: "SQL secret", trace: ["private"] }, { status, headers: { "set-cookie": "session=rotated" } }));
    const response = await DELETE(request("DELETE"), context);
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ detail });
    expect(response.headers.get("set-cookie")).toContain("rotated");
  });
  it("uses the backend's public error title when a 500 has no detail", async () => {
    fetcher.mockResolvedValue(Response.json({ title: "Internal Server Error", message: "Private database error", trace: ["private"] }, { status: 500 }));
    const response = await DELETE(request("DELETE"), context);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ detail: "Internal Server Error" });
  });
  it("rejects unexpected delete success, redirects and network errors", async () => {
    for (const status of [200, 302]) {
      fetcher.mockResolvedValue(new Response(null, { status, headers: { "set-cookie": "session=rotated" } }));
      const response = await DELETE(request("DELETE"), context);
      expect(response.status).toBe(502); expect(response.headers.get("set-cookie")).toContain("rotated");
    }
    fetcher.mockRejectedValue(new Error("secret")); expect((await DELETE(request("DELETE"), context)).status).toBe(502);
  });
  it.each(["http://backend.test", "http://backend.test/api/v1/advertisement/"])("lists scoped images with only allowed pagination, %s", async base => {
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", base);
    fetcher.mockResolvedValue(Response.json({ images: [image], nextCursor: "next" }));
    const response = await GET(request("GET", "?cursor=a%2Bb%3D&perPage=24&accountIdentifier=foreign"));
    expect(await response.json()).toEqual({ images: [image], nextCursor: "next" });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(fetcher).toHaveBeenCalledWith("http://backend.test/api/v1/advertisement/images?perPage=24&cursor=a%2Bb%3D", expect.objectContaining({ headers: expect.objectContaining({ Cookie: "session=A", "Accept-Language": "ko" }), cache: "no-store", redirect: "manual" }));
  });
  it("uses the new session Cookie after an account switch, never a cached account selection", async () => {
    fetcher.mockResolvedValue(Response.json({ images: [], nextCursor: null }));
    await GET(request("GET", "?accountIdentifier=A", {}, { cookie: "session=A" }));
    await GET(request("GET", "?accountIdentifier=B", {}, { cookie: "session=B" }));
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][1].headers.Cookie).toBe("session=A");
    expect(fetcher.mock.calls[1][1].headers.Cookie).toBe("session=B");
    expect(fetcher.mock.calls[0][0]).toBe(fetcher.mock.calls[1][0]);
    expect(fetcher.mock.calls[1][1].cache).toBe("no-store");
  });
  it("uploads schema-stripped base64 only, preserving CSRF and rotated cookies", async () => {
    fetcher.mockResolvedValue(Response.json(image, { status: 201, headers: { "set-cookie": "session=rotated; HttpOnly" } }));
    const response = await POST(request("POST"));
    expect(response.status).toBe(201); expect(await response.json()).toEqual(image);
    expect(response.headers.get("set-cookie")).toContain("rotated");
    expect(fetcher).toHaveBeenCalledWith("http://backend.test/api/v1/advertisement/images", expect.objectContaining({ method: "POST", body: JSON.stringify({ base64EncodedImage: "YWJj" }), headers: expect.objectContaining({ "Content-Type": "application/json", "X-XSRF-TOKEN": "csrf" }) }));
  });
  it("rejects missing session, cross-site and CSRF before reading/uploading", async () => {
    expect((await GET(request("GET", "", {}, { cookie: "" }))).status).toBe(401);
    expect((await POST(request("POST", "", {}, { cookie: "" }))).status).toBe(401);
    expect((await POST(request("POST", "", {}, { origin: "https://evil.test" }))).status).toBe(403);
    expect((await POST(request("POST", "", {}, { "sec-fetch-site": "cross-site" }))).status).toBe(403);
    expect((await POST(request("POST", "", {}, { "x-xsrf-token": "" }))).status).toBe(419);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each(["?perPage=0", "?perPage=101", "?perPage=1.5", `?cursor=${"x".repeat(2049)}`])("rejects invalid pagination %s", async query => {
    expect((await GET(request("GET", query))).status).toBe(422); expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects invalid, over-limit and malformed upload bodies", async () => {
    for (const body of [{}, { base64EncodedImage: "" }, { base64EncodedImage: "data:image/png;base64,YWJj" }, { base64EncodedImage: "!!!!" }, "{broken"]) expect((await POST(request("POST", "", body))).status).toBe(422);
    expect((await POST(request("POST", "", {}, { "content-length": String(bodyLimit + 1) }))).status).toBe(413);
    expect((await POST(request("POST", "", {}, { "content-type": "text/plain" }))).status).toBe(415);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("accepts the full 5 MiB limit without regex stack overflow", async () => {
    fetcher.mockResolvedValue(Response.json(image, { status: 201 }));
    const base64EncodedImage = Buffer.alloc(imageLimit).toString("base64");
    expect((await POST(request("POST", "", { base64EncodedImage }))).status).toBe(201);
  });
  it("rejects one byte over 5 MiB even when the base64 length still fits", async () => {
    const base64EncodedImage = Buffer.alloc(imageLimit + 1).toString("base64");
    expect((await POST(request("POST", "", { base64EncodedImage }))).status).toBe(422);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("bounds the actual request stream even without Content-Length", async () => {
    const response = await POST(request("POST", "", "x".repeat(bodyLimit + 1)));
    expect(response.status).toBe(413); expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([401,403,404,419,422,429,500])("masks upstream status %s and preserves cookies for list/upload/bytes", async status => {
    fetcher.mockImplementation(() => Promise.resolve(Response.json({ message: "SQL secret", trace: ["private"] }, { status, headers: { "set-cookie": "session=rotated" } })));
    for (const response of [await GET(request()), await POST(request("POST")), await bytes(request(), { params: Promise.resolve({ imageIdentifier: id }) })]) {
      expect(response.status).toBe(status); expect(await response.json()).toEqual({ message: "Advertisement is temporarily unavailable." }); expect(response.headers.get("set-cookie")).toContain("rotated");
    }
  });
  it("rejects invalid upstream schema, redirects and network errors", async () => {
    fetcher.mockResolvedValue(Response.json({}, { headers: { "set-cookie": "session=rotated" } }));
    const invalid = await POST(request("POST")); expect(invalid.status).toBe(502); expect(invalid.headers.get("set-cookie")).toContain("rotated");
    fetcher.mockResolvedValue(new Response("not json")); expect((await GET(request())).status).toBe(502);
    fetcher.mockResolvedValue(new Response(null, { status: 302 })); expect((await GET(request())).status).toBe(502);
    fetcher.mockRejectedValue(new Error("secret")); expect((await POST(request("POST"))).status).toBe(502);
    vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", ""); expect((await GET(request())).status).toBe(503);
  });
  it("proxies only private WebP with no shared caching, does not forward caller-selected account or URLs", async () => {
    fetcher.mockResolvedValue(new Response("WEBP", { headers: { "content-type": "image/webp", "cache-control": "public, max-age=999", "set-cookie": "session=rotated" } }));
    const response = await bytes(request("GET", "?accountIdentifier=foreign&url=https://evil.test"), { params: Promise.resolve({ imageIdentifier: id }) });
    expect(await response.text()).toBe("WEBP"); expect(response.headers.get("content-type")).toBe("image/webp"); expect(response.headers.get("cache-control")).toBe("private, no-store"); expect(response.headers.get("x-content-type-options")).toBe("nosniff"); expect(response.headers.get("set-cookie")).toContain("rotated");
    expect(fetcher.mock.calls[0][0]).toBe(`http://backend.test/api/v1/advertisement/images/${id}`);
    fetcher.mockClear(); expect((await bytes(request(), { params: Promise.resolve({ imageIdentifier: "../secret" }) })).status).toBe(404); expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValue(new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } })); expect((await bytes(request(), { params: Promise.resolve({ imageIdentifier: id }) })).status).toBe(502);
  });
});
