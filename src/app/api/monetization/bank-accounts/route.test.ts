import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";
import { POST as onboard } from "./onboarding-links/route";
import { POST as manage } from "./management-links/route";
const fetchMock = vi.fn();
const bank = {
  payoutAccountIdentifier: "11111111-1111-4111-8111-111111111111",
  bankName: "Bank",
  last4: "1234",
  currency: "USD",
  isDefault: true,
};
const input = { countryCode: "US" };
const req = (
  path = "",
  method = "GET",
  body?: unknown,
  extra: Record<string, string> = {},
) =>
  new NextRequest(
    `http://127.0.0.1:3100/api/monetization/bank-accounts${path}`,
    {
      method,
      headers: {
        cookie: "session=fixture",
        host: "127.0.0.1:3100",
        origin: "http://127.0.0.1:3100",
        "x-xsrf-token": "csrf",
        "accept-language": "ko",
        ...extra,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
  );
beforeEach(() => {
  vi.stubEnv("KPOOL_MONETIZATION_API_BASE_URL", "https://backend.test");
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it.each(["https://backend.test", "https://backend.test/api/v1/monetization"])(
  "forwards exact bank route, cookies and language from base %s, strips private extra fields",
  async (base) => {
    vi.stubEnv("KPOOL_MONETIZATION_API_BASE_URL", base);
    fetchMock.mockResolvedValue(
      Response.json(
        {
          bankAccounts: [{ ...bank, accountNumber: "PRIVATE" }],
          canReceivePayout: false,
          stripeAccount: "PRIVATE",
        },
        { headers: { "set-cookie": "session=rotated" } },
      ),
    );
    const response = await GET(req("?accountIdentifier=other"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      bankAccounts: [bank],
      canReceivePayout: false,
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toContain("rotated");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://backend.test/api/v1/monetization/bank-accounts",
      expect.objectContaining({
        redirect: "manual",
        cache: "no-store",
        headers: expect.objectContaining({
          Cookie: "session=fixture",
          "Accept-Language": "ko",
        }),
      }),
    );
  },
);
it("forwards the backend's onboarding countries", async () => {
  vi.stubEnv("KPOOL_MONETIZATION_API_BASE_URL", "https://backend.test");
  fetchMock.mockResolvedValue(
    Response.json({
      bankAccounts: [],
      canReceivePayout: false,
      onboardingCountryCodes: ["CA", "JP"],
    }),
  );
  expect(await (await GET(req())).json()).toEqual({
    bankAccounts: [],
    canReceivePayout: false,
    onboardingCountryCodes: ["CA", "JP"],
  });
});
it("issues onboarding with only the validated country and strips extra response data", async () => {
  fetchMock.mockResolvedValue(
    Response.json({
      onboardingUrl: "https://accounts.stripe.com/r/acct_fixture#alu_fixture",
      private: "secret",
    }),
  );
  const response = await onboard(req("/onboarding-links", "POST", input));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    onboardingUrl: "https://accounts.stripe.com/r/acct_fixture#alu_fixture",
  });
  expect(fetchMock).toHaveBeenCalledWith(
    "https://backend.test/api/v1/monetization/bank-accounts/onboarding-links",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify(input),
      headers: expect.objectContaining({ "X-XSRF-TOKEN": "csrf" }),
    }),
  );
});
it("issues bodyless management links", async () => {
  fetchMock.mockResolvedValue(
    Response.json({
      managementUrl: "https://connect.stripe.com/express/fixture",
    }),
  );
  expect((await manage(req("/management-links", "POST"))).status).toBe(200);
  expect(fetchMock).toHaveBeenCalledWith(
    "https://backend.test/api/v1/monetization/bank-accounts/management-links",
    expect.objectContaining({ method: "POST" }),
  );
  expect(fetchMock.mock.calls[0][1].body).toBeUndefined();
});
it.each([GET, onboard, manage])(
  "preserves public step-up code and cookies but masks debug errors",
  async (handler) => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          code: "recent_authentication_required",
          message: "PRIVATE",
          exception: "PRIVATE",
        },
        { status: 401, headers: { "set-cookie": "session=rotated" } },
      ),
    );
    const response = await handler(
      req(
        "",
        handler === GET ? "GET" : "POST",
        handler === onboard ? input : undefined,
      ),
    );
    expect(response.status).toBe(401);
    expect(await response.text()).not.toContain("PRIVATE");
    expect(response.headers.get("set-cookie")).toContain("rotated");
  },
);
it.each([
  "javascript:alert(1)",
  "https://evil.test/",
  "https://connect.stripe.com.evil.test/",
  "https://user:pass@connect.stripe.com/",
  "http://connect.stripe.com/",
  "invalid-url",
])("rejects unsafe issued links %s", async (url) => {
  fetchMock.mockResolvedValue(
    Response.json(
      { managementUrl: url },
      { headers: { "set-cookie": "session=rotated" } },
    ),
  );
  const response = await manage(req("", "POST"));
  expect(response.status).toBe(502);
  expect(response.headers.get("set-cookie")).toContain("rotated");
});
it.each([401, 403, 409, 422, 500, 503])(
  "masks backend error %s",
  async (status) => {
    fetchMock.mockResolvedValue(
      Response.json(
        { code: "INTERNAL", message: "PRIVATE", trace: "PRIVATE" },
        { status },
      ),
    );
    const response = await manage(req("", "POST"));
    expect(response.status).toBe(status);
    expect(await response.text()).not.toMatch(/PRIVATE|INTERNAL/);
  },
);
it("keeps cookies on invalid JSON/schema", async () => {
  fetchMock.mockResolvedValue(
    new Response("invalid json", {
      headers: { "set-cookie": "session=rotated" },
    }),
  );
  const response = await GET(req());
  expect(response.status).toBe(502);
  expect(response.headers.get("set-cookie")).toContain("rotated");
});
it("rejects target selection and malformed onboarding inputs without backend call", async () => {
  for (const body of [
    { ...input, accountIdentifier: "other" },
    { ...input, countryCode: "XX" },
    { ...input, email: "other@example.com" },
    null,
  ])
    expect((await onboard(req("", "POST", body))).status).toBe(422);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("rejects management request bodies", async () => {
  expect(
    (await manage(req("", "POST", { accountIdentifier: "other" }))).status,
  ).toBe(422);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("enforces cookie, CSRF and same origin including loopback Host", async () => {
  expect(
    (await manage(req("", "POST", undefined, { cookie: "" }))).status,
  ).toBe(401);
  expect(
    (await manage(req("", "POST", undefined, { "x-xsrf-token": "" }))).status,
  ).toBe(419);
  expect(
    (await manage(req("", "POST", undefined, { origin: "https://evil.test" })))
      .status,
  ).toBe(403);
  expect(
    (
      await manage(
        req("", "POST", undefined, { "sec-fetch-site": "cross-site" }),
      )
    ).status,
  ).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});
it("returns controlled errors for missing env or network failure", async () => {
  vi.stubEnv("KPOOL_MONETIZATION_API_BASE_URL", "");
  expect((await GET(req())).status).toBe(503);
  vi.stubEnv("KPOOL_MONETIZATION_API_BASE_URL", "https://backend.test");
  fetchMock.mockRejectedValue(new Error("PRIVATE"));
  const response = await GET(req());
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain("PRIVATE");
});
