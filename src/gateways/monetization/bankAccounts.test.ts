import { expect, it } from "vitest";
import { principalSchema } from "./monetizationPrincipal";
it("accepts synchronized bank-account grants on the generated principal contract", () => {
  expect(
    principalSchema.safeParse({
      principalIdentifier: "11111111-1111-4111-8111-111111111111",
      identityIdentifier: "11111111-1111-4111-8111-111111111111",
      status: "active",
      accountPrincipalCount: 1,
      policies: [
        {
          policyIdentifier: "11111111-1111-4111-8111-111111111111",
          name: "Owner",
          statements: [
            {
              effect: "allow",
              actions: ["bank_account_manage"],
              resourceTypes: ["bank_account"],
              condition: null,
            },
          ],
        },
      ],
    }).success,
  ).toBe(true);
});

import {
  bankAccountsApi,
  bankAccountsSchema,
  hasBankPermission,
  stripeConnectUrl,
} from "./bankAccounts";
import {
  clearBankRecovery,
  readBankRecovery,
  saveBankRecovery,
} from "./bankRecovery";
import { afterEach, vi } from "vitest";
const id = "11111111-1111-4111-8111-111111111111";
const principal = {
  principalIdentifier: id,
  identityIdentifier: id,
  status: "active" as const,
  accountPrincipalCount: 1,
  policies: [
    {
      policyIdentifier: id,
      name: "Owner",
      statements: [
        {
          effect: "allow" as const,
          actions: ["bank_account_manage" as const],
          resourceTypes: ["bank_account" as const],
          condition: null,
        },
      ],
    },
  ],
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  sessionStorage.clear();
});
it("applies allow/deny, resource and scalar/collection account conditions", () => {
  expect(hasBankPermission(principal, id)).toBe(true);
  expect(hasBankPermission({ ...principal, status: "suspended" }, id)).toBe(
    false,
  );
  const statement = principal.policies[0].statements[0];
  const check = (
    statements: Parameters<
      typeof hasBankPermission
    >[0]["policies"][number]["statements"],
  ) =>
    hasBankPermission(
      { ...principal, policies: [{ ...principal.policies[0], statements }] },
      id,
    );
  expect(check([statement, { ...statement, effect: "deny" }])).toBe(false);
  expect(check([{ ...statement, resourceTypes: ["payment_method"] }])).toBe(
    false,
  );
  expect(
    check([
      {
        ...statement,
        condition: {
          clauses: [
            { field: "resource:accountId", operator: "eq", value: [id] },
          ],
        },
      },
    ]),
  ).toBe(false);
  expect(
    check([
      {
        ...statement,
        condition: {
          clauses: [
            { field: "resource:accountId", operator: "in", value: [id] },
          ],
        },
      },
    ]),
  ).toBe(true);
  expect(
    check([
      {
        ...statement,
        condition: {
          clauses: [{ field: "resource:accountId", operator: "ne", value: id }],
        },
      },
    ]),
  ).toBe(false);
  expect(
    check([
      {
        ...statement,
        condition: {
          clauses: [
            { field: "resource:accountId", operator: "not_in", value: [id] },
          ],
        },
      },
    ]),
  ).toBe(false);
});
it.each([
  "javascript:alert(1)",
  "data:text/html,hi",
  "https://evil.test/",
  "https://connect.stripe.com.evil.test/",
  "https://connect.stripe.com:8443/",
])("rejects non-Stripe link %s", (url) =>
  expect(stripeConnectUrl.safeParse(url).success).toBe(false),
);
it("keeps non-JPY currencies and strips private fields recursively", () => {
  const data = bankAccountsSchema.safeParse({
    canReceivePayout: true,
    bankAccounts: [
      {
        payoutAccountIdentifier: id,
        bankName: null,
        last4: "1234",
        currency: "EUR",
        isDefault: false,
        accountNumber: "PRIVATE",
      },
    ],
    accountHolder: "PRIVATE",
  });
  expect(data.success).toBe(true);
  expect(JSON.stringify(data)).not.toContain("PRIVATE");
  expect(JSON.stringify(data)).toContain("EUR");
});
it("uses credentialed no-store browser GET and schema validation", async () => {
  const mock = vi
    .fn()
    .mockResolvedValue(
      Response.json({ canReceivePayout: false, bankAccounts: [] }),
    );
  vi.stubGlobal("fetch", mock);
  expect(await bankAccountsApi.list()).toEqual({
    ok: true,
    data: { canReceivePayout: false, bankAccounts: [] },
  });
  expect(mock).toHaveBeenCalledWith(
    "/api/monetization/bank-accounts",
    expect.objectContaining({
      credentials: "include",
      cache: "no-store",
      method: "GET",
    }),
  );
  mock.mockResolvedValue(Response.json({}));
  expect(await bankAccountsApi.list()).toEqual({ ok: false, status: 502 });
});
it("preserves recent-authentication requirement but not arbitrary error bodies", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: "recent_authentication_required", trace: "PRIVATE" },
          { status: 401 },
        ),
      ),
  );
  expect(await bankAccountsApi.list()).toEqual({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
});
it("fails closed on invalid JSON and network errors", async () => {
  const mock = vi.fn().mockResolvedValue(new Response("invalid"));
  vi.stubGlobal("fetch", mock);
  expect(await bankAccountsApi.list()).toEqual({ ok: false, status: 502 });
  mock.mockRejectedValue(new Error("PRIVATE"));
  expect(await bankAccountsApi.list()).toEqual({ ok: false, status: 502 });
});
it("stores only a bounded same-scope operation, never a Stripe link or account fields", () => {
  expect(saveBankRecovery("A", "management")).toBe(true);
  expect(readBankRecovery("A")).toBe("management");
  expect(readBankRecovery("B")).toBeNull();
  saveBankRecovery("A", "onboarding");
  vi.spyOn(Date, "now").mockReturnValue(Date.now() + 600001);
  expect(readBankRecovery("A")).toBeNull();
  clearBankRecovery();
});
