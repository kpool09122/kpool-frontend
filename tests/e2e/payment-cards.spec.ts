import { expect, test } from "./fixtures";
import { paymentCardsDictionaries } from "../../src/i18n/paymentCards";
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
          actions: [
            "payment_method_read",
            "card_registration_prepare",
            "payment_method_register",
            "payment_method_delete",
          ],
          resourceTypes: ["payment_method"],
          condition: null,
        },
      ],
    },
  ],
};
const card = {
  paymentMethodIdentifier: group,
  type: "card",
  brand: "visa",
  last4: "4242",
  expMonth: 12,
  expYear: 2030,
  isDefault: true,
  status: "active",
  archivedAt: null,
};
// Stripe SDK-boundary fixture, not Stripe's actual iframe/service or a real 3DS flow.
const stripeFixture = `window.__cardConfirmCount = 0; window.Stripe = function () {
  return {
    _registerWrapper() {}, registerAppInfo() {}, createToken() {}, confirmCardPayment() {},
    elements() {
      const fields = new Map();
      return {
        create(type) {
          const input = document.createElement('input');
          const listeners = new Map();
          const element = {
            type,
            on(name, callback) { listeners.set(name, callback); },
            off(name) { listeners.delete(name); },
            mount(target) {
              target.append(input);
              input.addEventListener('input', () => listeners.get('change')?.({ complete: input.value === 'complete' }));
            },
            unmount() { input.remove(); }, destroy() { fields.delete(type); }, update() {},
          };
          fields.set(type, element);
          return element;
        },
        getElement(type) { return fields.get(type); },
        update() {},
      };
    },
    async createPaymentMethod(data) {
      if (data.type !== 'card' || data.card.type !== 'cardNumber') throw new Error('Expected the Stripe card number element');
      return { paymentMethod: { id: 'pm_fixture' } };
    },
    async confirmCardSetup(secret) {
      if (secret !== 'seti_fixture_secret_fixture') throw new Error('Expected the prepared SetupIntent');
      window.__cardConfirmCount++;
      return { setupIntent: { id: 'seti_fixture', status: 'succeeded' } };
    },
  };
};`;
for (const locale of ["ja", "en", "ko"] as const)
  for (const width of [1280, 390])
    test(`card SDK fixture: ${locale} ${width}px add, completion retry, delete to zero`, async ({
      page,
    }, info) => {
      const t = paymentCardsDictionaries[locale];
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
      await page.route("https://js.stripe.com/**", (route) =>
        route.fulfill({
          contentType: "application/javascript",
          body: stripeFixture,
        }),
      );
      let cards = [
          card,
          {
            ...card,
            paymentMethodIdentifier: "77777777-7777-4777-8777-777777777777",
            brand: "mastercard",
            last4: "4444",
            isDefault: false,
          },
        ],
        complete = 0,
        prepare = 0;
      const writes: unknown[] = [];
      await page.route("**/api/monetization/payment-methods", (route) => {
        if (route.request().method() === "GET")
          return route.fulfill({ json: { paymentMethods: cards } });
        const body = route.request().postDataJSON();
        writes.push(body);
        expect(body).toEqual({ setupIntentIdentifier: "seti_fixture" });
        complete++;
        if (complete === 1) return route.fulfill({ status: 503, json: {} });
        cards = [
          ...cards,
          {
            ...card,
            paymentMethodIdentifier: "88888888-8888-4888-8888-888888888888",
            last4: "5556",
            isDefault: false,
          },
        ];
        return route.fulfill({ json: cards[2] });
      });
      await page.route("**/api/monetization/payment-methods/*", (route) => {
        expect(route.request().method()).toBe("DELETE");
        const id = route.request().url().split("/").at(-1);
        const removed = cards.find((candidate) => candidate.paymentMethodIdentifier === id);
        cards = cards.filter((c) => c.paymentMethodIdentifier !== id);
        if (removed?.isDefault && cards.length > 0) {
          cards[0] = { ...cards[0], isDefault: true };
        }
        return route.fulfill({ status: 204 });
      });
      // Routes are matched newest first; install setup route after the wildcard DELETE handler.
      await page.route(
        "**/api/monetization/payment-methods/setup-intents",
        (route) => {
          prepare++;
          expect(route.request().postDataJSON()).toEqual({ paymentMethodIdentifier: "pm_fixture" });
          return route.fulfill({
            status: 201,
            json: {
              setupIntentIdentifier: "seti_fixture",
              clientSecret: "seti_fixture_secret_fixture",
            },
          });
        },
      );
      await page.goto("/admin/monetization");
      const panel = page.getByRole("region", { name: t.title });
      await expect(panel.getByText(/4444/)).toBeVisible();
      const defaultCard = panel.getByRole("listitem").filter({
        has: page.getByText(t.defaultCard, { exact: true }),
      });
      await expect(defaultCard).toHaveCount(1);
      await expect(defaultCard).toContainText("4242");
      const badge = (await defaultCard.getByText(t.defaultCard, { exact: true }).boundingBox())!;
      const number = (await defaultCard.getByText(/4242/).boundingBox())!;
      const remove = (await defaultCard.getByRole("button", { name: t.remove, exact: true }).boundingBox())!;
      const row = (await defaultCard.boundingBox())!;
      expect(badge.x).toBeGreaterThan(number.x + number.width);
      expect(badge.x + badge.width).toBeLessThan(remove.x);
      expect(badge.y + badge.height / 2).toBeCloseTo(row.y + row.height / 2, 0);
      for (const name of ["Visa", "Mastercard"]) {
        const mark = panel.getByRole("img", { name });
        await expect(mark).toBeVisible();
        await expect.poll(() => mark.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
      }
      const add = panel.getByRole("button", { name: t.add, exact: true });
      const heading = (await panel.getByRole("heading", { name: t.title }).boundingBox())!;
      const action = (await add.boundingBox())!;
      expect(action.x).toBeGreaterThan(heading.x);
      expect(action.y).toBeLessThan(heading.y + heading.height);
      await add.click();
      expect(prepare).toBe(0);
      const dialog = page.getByRole("dialog", { name: t.add });
      await expect(dialog.getByRole("button", { name: t.cancel })).toHaveCount(0);
      const save = dialog.getByRole("button", { name: t.save, exact: true });
      for (const name of [t.cardNumber, t.expiry, t.securityCode]) {
        await expect(save).toBeDisabled();
        await dialog.getByRole("group", { name }).getByRole("textbox").fill("complete");
      }
      await save.click();
      await expect(panel.getByText(t.completionFailed)).toBeVisible();
      await expect(panel.getByText(t.saved, { exact: true })).toHaveCount(0);
      await panel.getByRole("button", { name: t.retryCompletion }).click();
      await expect(panel.getByText(t.saved, { exact: true })).toBeVisible();
      await expect(panel.getByText(/5556/)).toBeVisible();
      expect(prepare).toBe(1);
      expect(complete).toBe(2);
      expect(await page.evaluate("window.__cardConfirmCount")).toBe(1);
      await panel.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: info.outputPath(`cards-${locale}-${width}.png`),
        fullPage: true,
      });
      for (let n = 3; n > 0; n--) {
        await panel
          .getByRole("button", { name: t.remove, exact: true })
          .first()
          .click();
        const confirm = page.getByRole("dialog", { name: t.deleteTitle });
        if (n === 3) {
          await expect(confirm.getByRole("img", { name: "Visa" })).toBeVisible();
          await expect(confirm.getByText(/4242/)).toBeVisible();
        }
        await confirm.getByRole("button", { name: t.remove, exact: true }).click();
        await expect(
          panel.getByRole("button", { name: t.remove, exact: true }),
        ).toHaveCount(n - 1);
        if (n === 3) await expect(defaultCard).toContainText("4444");
      }
      await expect(panel.getByText(t.empty)).toBeVisible();
      await expect(defaultCard).toHaveCount(0);
      expect(JSON.stringify(writes)).not.toContain("secret");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      expect(
        await page.evaluate(() =>
          JSON.stringify({ ...sessionStorage, ...localStorage }),
        ),
      ).not.toContain("secret");
    });

test("social step-up reveals cards and returns to an expired operation without replaying it", async ({
  page,
}) => {
  const t = paymentCardsDictionaries.ja;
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
  let authenticated = false;
  let removed = false;
  let expireOnDelete = true;
  await page.route("**/api/monetization/payment-methods", (route) =>
    authenticated
      ? route.fulfill({ json: { paymentMethods: removed ? [] : [card] } })
      : route.fulfill({ status: 401, json: { code: "recent_authentication_required" } }),
  );
  await page.route(`**/api/monetization/payment-methods/${group}`, (route) => {
    if (expireOnDelete) {
      expireOnDelete = false;
      authenticated = false;
      return route.fulfill({
        status: 401,
        json: { code: "recent_authentication_required" },
      });
    }
    removed = true;
    return route.fulfill({ status: 204 });
  });
  await page.route(
    "**/api/identity/auth/step-up/social/google/redirect?returnTo=payment-cards",
    (route) => {
      authenticated = true;
      return route.fulfill({ json: { redirectUrl: "/admin/monetization" } });
    },
  );
  await page.goto("/admin/monetization");
  const panel = page.getByRole("region", { name: t.title });
  const verify = panel.getByRole("button", { name: "本人確認を行う", exact: true });
  await expect(verify).toBeVisible();
  await expect(panel.getByRole("button", { name: t.add })).toHaveCount(0);
  await expect(panel.getByText(/4242/)).toHaveCount(0);
  await verify.click();
  await page.getByRole("dialog").getByRole("button", { name: /Google/ }).click();
  await expect(panel.getByRole("button", { name: t.add })).toBeVisible();
  await panel.getByRole("button", { name: t.remove, exact: true }).click();
  await page
    .getByRole("dialog", { name: t.deleteTitle })
    .getByRole("button", { name: t.remove })
    .click();
  await verify.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Google/ })
    .click();
  await expect(page).toHaveURL(/\/admin\/monetization$/);
  await expect(panel.getByText(t.resumeDescription)).toBeVisible();
  expect(removed).toBe(false);
  await panel.getByRole("button", { name: t.resume }).click();
  await expect(panel.getByText(t.empty)).toBeVisible();
  expect(removed).toBe(true);
});
