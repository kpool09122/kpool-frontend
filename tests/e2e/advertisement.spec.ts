import { expect, test, type Page } from "./fixtures";
import { dictionaries } from "../../src/i18n/dictionaries";
import type { Locale } from "../../src/i18n/locales";
const actor = "11111111-1111-1111-1111-111111111111";
const account = "22222222-2222-2222-2222-222222222222";
const principalId = "33333333-3333-3333-3333-333333333333";
const identity = { identityIdentifier: actor, identityName: "member", email: "member@example.com", language: "ja", accountIdentifier: account, accountPrincipalIdentifier: principalId, accountPrincipalStatus: "active", accountIdentityCount: 1, accountType: "corporation", accountPolicies: [{ policyIdentifier: actor, name: "Account admin", isSystemPolicy: true, statements: [{ effect: "allow", actions: ["account:update"], resourceTypes: ["ACCOUNT"] }] }], siteManagementPrincipalIdentifier: "44444444-4444-4444-4444-444444444444", siteManagementPrincipalStatus: "active", siteManagementPolicies: [{ policyIdentifier: actor, name: "Site admin", statements: [{ effect: "allow", actions: ["principal-group:manage"], resourceTypes: ["principal_group"], condition: null }] }], account: { accountIdentifier: account, name: "Member Account", email: "member@example.com", status: "active", type: "corporation", accountCategory: "general", phone: null, address: null }, originalAccount: null, delegationIdentifier: null, switchableAccounts: [] };
const principal = { principalIdentifier: principalId, identityIdentifier: actor, status: "active", accountPrincipalCount: 1, policies: [{ policyIdentifier: principalId, name: "Owner", statements: [{ effect: "allow", actions: ["principal_group_manage"], resourceTypes: ["principal_group"], condition: null }] }] };
async function prepare(page: Page, locale: Locale = "ja", corporation = true) {
  await page.context().addCookies([
    ...[["kpool-mock-account-status", "active"], ["kpool-locale", locale], ["kpool-e2e-site-management", "administrator"], ...(corporation ? [["kpool-mock-account-policy", "update"]] : [])].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: "/" })),
  ]);
  await page.route("**/api/identity/auth/me", route => route.fulfill({ json: { ...identity, language: locale, accountType: corporation ? "corporation" : "individual", account: { ...identity.account, type: corporation ? "corporation" : "individual" } } }));
}
for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280, 390]) test(`${locale} ${width}px: fresh direct load and explicit activation`, async ({ page }, testInfo) => {
  const t = dictionaries[locale].admin; await prepare(page, locale); await page.setViewportSize({ width, height: 900 });
  let active = false, writes = 0;
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ status: active ? 200 : 404, json: active ? principal : {} }));
  await page.route("**/api/advertisement/activation", async route => { writes++; await new Promise(resolve => setTimeout(resolve, 150)); active = true; await route.fulfill({ status: 201, json: { principalIdentifier: principalId, identityIdentifier: actor } }); });
  await page.goto("/admin/advertisement");
  await expect(page.getByRole("heading", { name: t.advertisementMenu, exact: true })).toBeVisible();
  await expect.poll(async () => {
    const heading = await page.getByRole("heading", { name: t.advertisementMenu, exact: true }).boundingBox();
    const toggle = await page.locator("aside > button").boundingBox();
    return heading && toggle ? heading.x - (toggle.x + toggle.width) : -1;
  }).toBeGreaterThanOrEqual(0);
  const links = page.locator("aside a");
  const advertisementLink = page.locator("aside").getByRole("link", { name: t.advertisementMenu, exact: true, includeHidden: true });
  await expect(advertisementLink).toHaveCount(1);
  const labels = await links.allTextContents();
  expect(labels.indexOf(t.advertisementMenu)).toBe(labels.indexOf(t.siteManagementMenu) + 1);
  expect(labels.indexOf(t.accountSettingsMenu)).toBe(labels.indexOf(t.advertisementMenu) + 1);
  expect(writes).toBe(0);
  await page.getByRole("button", { name: t.advertisement.activate, exact: true }).click();
  await expect(page.getByRole("button", { name: t.advertisement.activating })).toBeDisabled();
  await expect(page).toHaveURL(/\/admin\/wiki\/editing$/);
  await expect(advertisementLink).toHaveCount(0);
  expect(writes).toBe(1); await expect(page.getByRole("button", { name: t.advertisement.activate, exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`advertisement-${locale}-${width}.png`), fullPage: true });
});
test("409 refetches a suspended snapshot and cannot reactivate", async ({ page }) => {
  await prepare(page); let active = false, writes = 0;
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ status: active ? 200 : 404, json: active ? { ...principal, status: "suspended" } : {} }));
  await page.route("**/api/advertisement/activation", route => { active = true; writes++; return route.fulfill({ status: 409, json: {} }); });
  await page.goto("/admin/advertisement"); await page.getByRole("button", { name: dictionaries.ja.admin.advertisement.activate, exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/wiki\/editing$/); expect(writes).toBe(1);
  await expect(page.getByRole("button", { name: dictionaries.ja.admin.advertisement.activate, exact: true })).toHaveCount(0);
});
for (const status of [403, 500]) test(`read error ${status} does not expose activation`, async ({ page }) => {
  await prepare(page); await page.route("**/api/advertisement/principal/me", route => route.fulfill({ status, json: {} }));
  await page.goto("/admin/advertisement"); const t = dictionaries.ja.admin.advertisement;
  await expect(page.getByText(status === 403 ? t.forbidden : t.error)).toBeVisible();
  await expect(page.getByRole("button", { name: t.activate, exact: true })).toHaveCount(0);
});
test("individual account has no entry and direct URL cannot activate", async ({ page }) => {
  await prepare(page, "ja", false); let writes = 0;
  await page.route("**/api/advertisement/activation", route => { writes++; return route.fulfill({ status: 403, json: {} }); });
  await page.goto("/admin/advertisement"); await expect(page).not.toHaveURL(/\/admin\/advertisement$/);
  await expect(page.getByRole("link", { name: dictionaries.ja.admin.advertisementMenu, exact: true })).toHaveCount(0); expect(writes).toBe(0);
});
