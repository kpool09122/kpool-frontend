import { afterEach, expect, it, vi } from "vitest";
import { getWikiTrafficReport } from "./analyzeReports";
import { trafficReport } from "../../../tests/fixtures/analyzeTraffic";
const mocks = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/gateways/support/browserApiFetch", () => ({
  browserApiFetch: (...args: unknown[]) => mocks.fetch(...args),
}));
afterEach(() => mocks.fetch.mockReset());
it("uses generated schema, credentials, no-store and cancellation", async () => {
  const signal = new AbortController().signal;
  mocks.fetch.mockResolvedValue(Response.json(trafficReport));
  expect(await getWikiTrafficReport("query", signal)).toEqual({
    status: "available",
    report: trafficReport,
  });
  expect(mocks.fetch).toHaveBeenCalledWith("/api/analyze/wiki/traffic?query", {
    credentials: "include",
    cache: "no-store",
    signal,
  });
});
it.each([400, 401, 403, 422, 429, 500, 503])(
  "returns HTTP %i without leaking body",
  async (status) => {
    mocks.fetch.mockResolvedValue(
      Response.json({ trace: "secret" }, { status }),
    );
    expect(await getWikiTrafficReport("")).toEqual({
      status: "error",
      httpStatus: status,
    });
  },
);
it.each([{}, { ...trafficReport, inbound: null }, "invalid json"])(
  "rejects malformed traffic success",
  async (payload) => {
    mocks.fetch.mockResolvedValue(
      typeof payload === "string"
        ? new Response(payload)
        : Response.json(payload),
    );
    expect(await getWikiTrafficReport("")).toEqual({
      status: "error",
      httpStatus: 502,
    });
  },
);
it("handles network failure", async () => {
  mocks.fetch.mockRejectedValue(new Error("secret"));
  expect(await getWikiTrafficReport("")).toEqual({
    status: "error",
    httpStatus: 502,
  });
});
