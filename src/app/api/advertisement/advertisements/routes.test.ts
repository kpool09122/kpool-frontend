import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET, POST } from "./route";
import { GET as detail, PATCH, DELETE } from "./[identifier]/route";
const id = "33333333-3333-4333-8333-333333333333";
const payload = { wikiIdentifier: id, imageIdentifier: id, mobileImageIdentifier: "44444444-4444-4444-8444-444444444444", destinationUrl: "https://example.com", cpc: 20, budget: 500, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", autoRenew: true };
const request = (method = "GET", body?: unknown, headers: Record<string,string> = {}) => new NextRequest("http://localhost/api/advertisement/advertisements?accountIdentifier=foreign&cursor=a%2Bb", { method, headers: { cookie: "session=secret", "accept-language": "ja", "x-xsrf-token": "csrf", "content-type": "application/json", ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
beforeEach(() => { vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "https://backend.test"); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("lists only pagination and forwards cookie/language, no store", async () => {
 const fetch = vi.fn().mockResolvedValue(Response.json({ advertisements: [], nextCursor: null })); vi.stubGlobal("fetch", fetch);
 expect((await GET(request())).status).toBe(200);
 expect(fetch).toHaveBeenCalledWith("https://backend.test/api/v1/advertisement/advertisements?perPage=24&cursor=a%2Bb", expect.objectContaining({ cache: "no-store", headers: expect.objectContaining({ Cookie: "session=secret", "Accept-Language": "ja" }) }));
});
it("creates only generated allowed fields, preserving rotated cookies", async () => {
 const fetch = vi.fn().mockResolvedValue(Response.json({ advertisementIdentifier: id }, { status: 201, headers: { "set-cookie": "session=rotated" } })); vi.stubGlobal("fetch", fetch);
 const response = await POST(request("POST", { ...payload, accountIdentifier: "foreign", actorIdentifier: "forged" }));
 expect(response.status).toBe(201); expect(response.headers.get("set-cookie")).toContain("rotated");
 expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(payload);
});
it.each([401,403,404,422,500])("masks upstream %i details and keeps cookies", async status => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ trace: "secret", message: "private" }, { status, headers: { "set-cookie": "session=rotated" } })));
 const response = await POST(request("POST", payload)); expect(response.status).toBe(status); expect(await response.text()).not.toMatch(/secret|private/); expect(response.headers.get("set-cookie")).toContain("rotated");
});
it.each(["POST", "PATCH"] as const)("forwards public %s validation errors and rotated cookies", async method => {
 const validation = { detail: "予算を見直してください。", errors: { budget: ["予算を見直してください。"] } };
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...validation, trace: "secret", message: "private" }, { status: 422, headers: { "set-cookie": "session=rotated" } })));
 const response = await (method === "POST" ? POST(request(method, payload)) : PATCH(request(method, payload), { params: Promise.resolve({ identifier: id }) }));
 expect(response.status).toBe(422);
 expect(await response.json()).toEqual(validation);
 expect(response.headers.get("set-cookie")).toContain("rotated");
});
it("rejects invalid payload, UUID, query, missing session, CSRF and cross origin without fetch", async () => {
 const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
 expect((await POST(request("POST", { ...payload, destinationUrl: "javascript:alert(1)" }))).status).toBe(422);
 expect((await POST(request("POST", { ...payload, mobileImageIdentifier: undefined }))).status).toBe(422);
 expect((await POST(request("POST", { ...payload, mobileImageIdentifier: "invalid" }))).status).toBe(422);
 expect((await POST(request("POST", payload, { origin: "https://evil.test" }))).status).toBe(403);
 expect((await POST(request("POST", payload, { "x-xsrf-token": "" }))).status).toBe(419);
 expect((await GET(request("GET", undefined, { cookie: "" }))).status).toBe(401);
 expect((await GET(new NextRequest("http://localhost/api/advertisement/advertisements?perPage=101", { headers: { cookie: "session=x" } }))).status).toBe(422);
 expect((await detail(request(), { params: Promise.resolve({ identifier: "bad" }) })).status).toBe(404);
 expect(fetch).not.toHaveBeenCalled();
});
it("returns complete saved detail through the full configured prefix", async () => {
 vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", "https://backend.test/api/v1/advertisement/");
 const body = { ...payload, advertisementIdentifier: id, wikiName: "TWICE", imageUrl: "https://backend.test/image", mobileImageUrl: "https://backend.test/mobile-image", status: "unpublished" };
 const fetch = vi.fn().mockResolvedValue(Response.json(body)); vi.stubGlobal("fetch", fetch);
 const response = await detail(request(), { params: Promise.resolve({ identifier: id }) });
 expect(response.status).toBe(200); expect(await response.json()).toEqual(body);
 expect(fetch.mock.calls[0][0]).toBe(`https://backend.test/api/v1/advertisement/advertisements/${id}`);
 expect(response.headers.get("cache-control")).toBe("no-store");
});
it("bounds chunked JSON and masks invalid upstream JSON with cookies intact", async () => {
 const fetch = vi.fn().mockResolvedValue(new Response("invalid JSON", { headers: { "set-cookie": "session=rotated" } })); vi.stubGlobal("fetch", fetch);
 expect((await POST(request("POST", { ...payload, padding: "x".repeat(17000) }))).status).toBe(413); expect(fetch).not.toHaveBeenCalled();
 const response = await GET(request()); expect(response.status).toBe(502); expect(response.headers.get("set-cookie")).toContain("rotated");
 vi.stubEnv("KPOOL_ADVERTISEMENT_API_BASE_URL", ""); expect((await GET(request())).status).toBe(503);
});
it("accepts loopback same origin with Host, rejects malformed upstream detail", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ advertisementIdentifier: id })));
 const req = request("POST", payload, { origin: "http://127.0.0.1:3110", host: "127.0.0.1:3110" }); expect((await POST(req)).status).toBe(200);
 expect((await detail(request(), { params: Promise.resolve({ identifier: id }) })).status).toBe(502);
});

it("updates editable fields only and returns generated update response", async () => {
 const { wikiIdentifier, ...editable } = payload;
 const updated = { ...payload, advertisementIdentifier: id, status: "unpublished" };
 const fetch = vi.fn().mockResolvedValue(Response.json(updated, { headers: { "set-cookie": "session=rotated" } })); vi.stubGlobal("fetch", fetch);
 const response = await PATCH(request("PATCH", { ...payload, accountIdentifier: "forged" }), { params: Promise.resolve({ identifier: id }) });
 expect(response.status).toBe(200); expect(await response.json()).toEqual(updated);
 expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(editable);
 expect(response.headers.get("set-cookie")).toContain("rotated");
 expect(fetch).toHaveBeenCalledWith(`https://backend.test/api/v1/advertisement/advertisements/${id}`, expect.objectContaining({ method: "PATCH" }));
 expect(wikiIdentifier).toBe(id);
});
it("deletes with no body, preserving cookies and no-store", async () => {
 const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204, headers: { "set-cookie": "session=rotated" } })); vi.stubGlobal("fetch", fetch);
 const response = await DELETE(request("DELETE"), { params: Promise.resolve({ identifier: id }) });
 expect(response.status).toBe(204); expect(await response.text()).toBe(""); expect(response.headers.get("set-cookie")).toContain("rotated");
 expect(fetch).toHaveBeenCalledWith(`https://backend.test/api/v1/advertisement/advertisements/${id}`, expect.objectContaining({ method: "DELETE", cache: "no-store" }));
});

it.each([401,403,404,409,422,500])("masks mutation error %i with rotated cookies for both methods", async status => {
 for (const method of ["PATCH", "DELETE"] as const) {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ message: "private", trace: "secret" }, { status, headers: { "set-cookie": "session=rotated" } })));
 const response = await (method === "PATCH" ? PATCH(request(method, payload), { params: Promise.resolve({ identifier: id }) }) : DELETE(request(method), { params: Promise.resolve({ identifier: id }) }));
 expect(response.status).toBe(status); expect(await response.text()).not.toMatch(/private|secret/); expect(response.headers.get("set-cookie")).toContain("rotated");
 }
});
it("guards both mutation routes before upstream calls", async () => {
 const fetch = vi.fn(); vi.stubGlobal("fetch", fetch); const context = { params: Promise.resolve({ identifier: id }) };
 for (const method of ["PATCH", "DELETE"] as const) {
 const run = (headers: Record<string,string>, identifier = id) => method === "PATCH" ? PATCH(request(method, payload, headers), { params: Promise.resolve({ identifier }) }) : DELETE(request(method, undefined, headers), { params: Promise.resolve({ identifier }) });
 expect((await run({ cookie: "" })).status).toBe(401);
 expect((await run({ "x-xsrf-token": "" })).status).toBe(419);
 expect((await run({ origin: "https://evil.test" })).status).toBe(403);
 expect((await run({ "sec-fetch-site": "cross-site" })).status).toBe(403);
 expect((await run({}, "invalid")).status).toBe(404);
 }
 expect((await PATCH(request("PATCH", { ...payload, cpc: 1 }), context)).status).toBe(422);
 expect((await PATCH(request("PATCH", { ...payload, destinationUrl: "data:text/html,secret" }), context)).status).toBe(422);
 expect((await PATCH(request("PATCH", { ...payload, padding: "x".repeat(17000) }), context)).status).toBe(413);
 expect((await PATCH(request("PATCH", payload, { "content-type": "text/plain" }), context)).status).toBe(415);
 expect(fetch).not.toHaveBeenCalled();
});
it("masks invalid update responses with cookies and unexpected delete success", async () => {
 vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({}, { headers: { "set-cookie": "session=rotated" } })));
 const response = await PATCH(request("PATCH", payload), { params: Promise.resolve({ identifier: id }) });
 expect(response.status).toBe(502); expect(response.headers.get("set-cookie")).toContain("rotated");
 expect((await DELETE(request("DELETE"), { params: Promise.resolve({ identifier: id }) })).status).toBe(502);
});
