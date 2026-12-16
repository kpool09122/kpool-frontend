import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { GET } from "./wiki/traffic/route";
import {
  trafficReport,
  trafficWikiId,
} from "../../../../tests/fixtures/analyzeTraffic";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it.each(["https://backend.test/", "https://backend.test/api/v1/analyze/"])(
  "uses generated traffic contract and allowlisted query with base %s",
  async (base) => {
    vi.stubEnv("KPOOL_ANALYZE_API_BASE_URL", base);
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json(trafficReport, {
          headers: { "set-cookie": "session=rotated" },
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const response = await GET(
      new NextRequest(
        `https://frontend.test/api/analyze/wiki/traffic?from=2020-01-01&to=2020-01-01&wikiIdentifier=${trafficWikiId}&translationSetIdentifier=bad&language=ko&account=secret&country=JP`,
        { headers: { cookie: "session=original", "accept-language": "ko" } },
      ),
    );
    expect(fetch).toHaveBeenCalledWith(
      `https://backend.test/api/v1/analyze/wiki/traffic?from=2020-01-01&to=2020-01-01&wikiIdentifier=${trafficWikiId}`,
      expect.objectContaining({
        cache: "no-store",
        headers: expect.objectContaining({
          Cookie: "session=original",
          "Accept-Language": "ko",
        }),
      }),
    );
    expect(await response.json()).toEqual(trafficReport);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toContain("session=rotated");
  },
);
it.each([400, 401, 403, 422, 429, 500, 503, 200])(
  "masks upstream errors/schema failure %i and preserves Set-Cookie",
  async (status) => {
    vi.stubEnv("KPOOL_ANALYZE_API_BASE_URL", "https://backend.test");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { trace: "secret", exception: "private" },
            { status, headers: { "set-cookie": "session=rotated" } },
          ),
        ),
    );
    const response = await GET(
      new NextRequest("https://frontend.test/api/analyze/wiki/traffic"),
    );
    expect(response.status).toBe(status === 200 ? 502 : status);
    expect(await response.json()).toEqual({
      message: "Analyze request could not be completed.",
    });
    expect(response.headers.get("set-cookie")).toContain("session=rotated");
  },
);
it("handles unconfigured upstream without fetching", async () => {
  vi.stubEnv("KPOOL_ANALYZE_API_BASE_URL", "");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect(
    (
      await GET(
        new NextRequest("https://frontend.test/api/analyze/wiki/traffic"),
      )
    ).status,
  ).toBe(503);
  expect(fetch).not.toHaveBeenCalled();
});
it("masks network and invalid JSON failures", async () => {
  vi.stubEnv("KPOOL_ANALYZE_API_BASE_URL", "https://backend.test");
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new Error("secret"))
    .mockResolvedValueOnce(
      new Response("bad json", {
        headers: { "set-cookie": "session=rotated" },
      }),
    );
  vi.stubGlobal("fetch", fetch);
  for (let i = 0; i < 2; i++) {
    const response = await GET(
      new NextRequest("https://frontend.test/api/analyze/wiki/traffic"),
    );
    expect(response.status).toBe(502);
    expect(JSON.stringify(await response.json())).not.toContain("secret");
    if (i === 1)
      expect(response.headers.get("set-cookie")).toContain("session=rotated");
  }
});
