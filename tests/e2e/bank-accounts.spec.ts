import { expect, test } from "./fixtures";
import { bankAccountsDictionaries } from "../../src/i18n/bankAccounts";
const actor = "11111111-1111-1111-1111-111111111111",
  account = "22222222-2222-2222-2222-222222222222",
  principalId = "33333333-3333-3333-3333-333333333333",
  group = "66666666-6666-4666-8666-666666666666";
const identity = {
  identityIdentifier: actor,
  identityName: "member",
  email: "member@example.com",
  language: "ja",
  accountIdentifier: account,
  accountPrincipalIdentifier: principalId,
  accountPrincipalStatus: "active",
  accountIdentityCount: 2,
  accountType: "individual",
  accountPolicies: [],
  siteManagementPrincipalStatus: "active",
  siteManagementPolicies: [],
  account: {
    accountIdentifier: account,
    name: "Member Account",
    email: "member@example.com",
    status: "active",
    type: "individual",
    accountCategory: "general",
    phone: null,
    address: null,
  },
  originalAccount: null,
  delegationIdentifier: null,
  switchableAccounts: [],
  authenticationMethods: { passkeyCount: 0, linkedSocialProviders: ["google"] },
};
const principal = {
  principalIdentifier: principalId,
  identityIdentifier: actor,
  status: "active",
  accountPrincipalCount: 2,
  policies: [
    {
      policyIdentifier: group,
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
};
const bank = {
  payoutAccountIdentifier: group,
  bankName: "Example Bank",
  last4: "1234",
  currency: "USD",
  isDefault: true,
};
const onboardingUrl = "https://accounts.stripe.com/r/acct_fixture#alu_fixture";
for (const locale of ["ja", "en", "ko"] as const)
  for (const width of [1280, 390])
    test(`bank API fixture: ${locale} ${width}px onboarding, return, management, synchronized updates`, async ({
      page,
    }, info) => {
      const t = bankAccountsDictionaries[locale];
      await page.setViewportSize({ width, height: 900 });
      await page.context().addCookies(
        [
          ["kpool-mock-account-status", "active"],
          ["kpool-locale", locale],
        ].map(([name, value]) => ({
          name,
          value,
          domain: "127.0.0.1",
          path: "/",
        })),
      );
      await page.route("**/api/identity/auth/me", (route) =>
        route.fulfill({ json: { ...identity, language: locale } }),
      );
      await page.route("**/api/monetization/principal/me", (route) =>
        route.fulfill({ json: principal }),
      );
      let banks: (typeof bank)[] = [],
        onboarding = 0,
        management = 0;
      await page.route("**/api/monetization/bank-accounts", (route) =>
        route.fulfill({
          json: {
            bankAccounts: banks,
            canReceivePayout: false,
            onboardingCountryCodes: ["CA", "JP"],
          },
        }),
      );
      await page.route(
        "**/api/monetization/bank-accounts/onboarding-links",
        (route) => {
          expect(route.request().postDataJSON()).toEqual({
            countryCode: "CA",
          });
          onboarding++;
          return route.fulfill({
            json: { onboardingUrl },
          });
        },
      );
      await page.route(
        "**/api/monetization/bank-accounts/management-links",
        (route) => {
          management++;
          return route.fulfill({
            json: {
              managementUrl: "https://connect.stripe.com/express/fixture",
            },
          });
        },
      );
      await page.route(/^https:\/\/(accounts|connect)\.stripe\.com\//, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: "<h1>Stripe boundary fixture</h1>",
        }),
      );
      const path = "/admin/monetization/bank-accounts";
      await page.goto(path);
      const region = page.getByRole("region", { name: t.title, exact: true });
      await expect(region.getByText(t.registrationDelay, { exact: true })).toBeVisible();
      await expect(page.getByRole("tab", { name: t.tab })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await region.getByLabel(t.country, { exact: true }).selectOption("CA");
      await region.getByRole("button", { name: t.register }).click();
      await expect(page).toHaveURL(onboardingUrl);
      expect(onboarding).toBe(1);
      // Returning with no webhook state is not success; expiry must issue a fresh authorized POST.
      await page.goto(path);
      await expect(region.getByRole("button", { name: t.register })).toBeVisible();
      expect(onboarding).toBe(1);
      await region.getByLabel(t.country, { exact: true }).selectOption("CA");
      await region.getByRole("button", { name: t.register }).click();
      await expect(page).toHaveURL(onboardingUrl);
      expect(onboarding).toBe(2);
      banks = [{ ...bank, bankName: "三菱UFJ銀行" }];
      await page.goto(path);
      await expect(region.getByText(/•••• 1234 USD/)).toBeVisible();
      const logo = region.locator('img[src$="/bank-logos/mufg.svg"]');
      await expect(logo).toBeVisible();
      await expect
        .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
        .toBeGreaterThan(0);
      await region.getByRole("button", { name: t.manage }).click();
      await expect(page).toHaveURL(
        "https://connect.stripe.com/express/fixture",
      );
      expect(management).toBe(1);
      banks = [{ ...bank, bankName: "신한은행", last4: "5678", currency: "KRW" }];
      await page.goto(path);
      await expect(region.getByText(/•••• 5678 KRW/)).toBeVisible();
      await region.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath("bank-accounts.png"),
        fullPage: true,
      });
      banks = [];
      await page.reload();
      await expect(region.getByRole("button", { name: t.register })).toBeVisible();
      await expect(region.getByRole("button", { name: t.manage })).toHaveCount(
        0,
      );
      await expect(region.getByText(/5678/)).toHaveCount(0);
    });
test("social step-up returns to the bank route and explicitly resumes management", async ({
  page,
}) => {
  const t = bankAccountsDictionaries.ja;
  await page.context().addCookies([
    {
      name: "kpool-mock-account-status",
      value: "active",
      domain: "127.0.0.1",
      path: "/",
    },
    { name: "kpool-locale", value: "ja", domain: "127.0.0.1", path: "/" },
  ]);
  await page.route("**/api/identity/auth/me", (route) =>
    route.fulfill({ json: identity }),
  );
  await page.route("**/api/monetization/principal/me", (route) =>
    route.fulfill({ json: principal }),
  );
  await page.route("**/api/monetization/bank-accounts", (route) =>
    route.fulfill({ json: { bankAccounts: [bank], canReceivePayout: false } }),
  );
  let calls = 0;
  await page.route(
    "**/api/monetization/bank-accounts/management-links",
    (route) => {
      calls++;
      return calls === 1
        ? route.fulfill({
            status: 401,
            json: { code: "recent_authentication_required" },
          })
        : route.fulfill({
            json: {
              managementUrl: "https://connect.stripe.com/express/fixture",
            },
          });
    },
  );
  await page.route(
    "**/api/identity/auth/step-up/social/google/redirect?returnTo=bank-accounts",
    (route) =>
      route.fulfill({
        json: {
          redirectUrl: `${new URL(page.url()).origin}/admin?authReturnTo=${encodeURIComponent("/admin/monetization/bank-accounts")}`,
        },
      }),
  );
  await page.route("https://connect.stripe.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Stripe fixture" }),
  );
  await page.goto("/admin/monetization/bank-accounts");
  await page.getByRole("button", { name: t.manage }).click();
  await page.getByRole("button", { name: "本人確認を行う" }).click();
  await page.getByRole("button", { name: /Google/ }).click();
  await expect(page).toHaveURL(/\/admin\/monetization\/bank-accounts$/);
  await expect(page.getByText(t.resume)).toBeVisible();
  expect(calls).toBe(1);
  await page.getByRole("button", { name: t.manage }).click();
  await expect(page).toHaveURL("https://connect.stripe.com/express/fixture");
  expect(calls).toBe(2);
});
