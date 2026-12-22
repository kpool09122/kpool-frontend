import { expect, test, type Page } from "./fixtures";
import { dictionaries } from "../../src/i18n/dictionaries";
import type { Locale } from "../../src/i18n/locales";
const actor = "11111111-1111-1111-1111-111111111111";
const account = "22222222-2222-2222-2222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const next = "44444444-4444-4444-8444-444444444444";
const identity = { identityIdentifier: actor, identityName: "member", email: "member@example.com", language: "ja", accountIdentifier: account, accountPrincipalIdentifier: "33333333-3333-3333-3333-333333333333", accountPrincipalStatus: "active", accountIdentityCount: 2, accountType: "corporation", accountPolicies: [], siteManagementPrincipalStatus: "active", siteManagementPolicies: [], account: { accountIdentifier: account, name: "Member Account", email: "member@example.com", status: "active", type: "corporation", accountCategory: "general", phone: null, address: null }, originalAccount: null, delegationIdentifier: null, switchableAccounts: [] };
const principal = (actions: string[]) => ({ principalIdentifier: id, identityIdentifier: actor, status: "active", accountPrincipalCount: 2, policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions, resourceTypes: ["advertisement", "image", "principal_group"], condition: null }] }] });
const item = { advertisementIdentifier: id, wikiIdentifier: id, imageIdentifier: id, imageUrl: "https://untrusted.example/never-request", cpc: 20, budget: 1234, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", status: "unpublished", destinationUrl: "https://example.com/campaign", autoRenew: true };
const webp = Buffer.from("UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoBAAEAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=", "base64");
async function prepare(page: Page, locale: Locale, actions = ["advertisement_read", "advertisement_create", "image_read", "image_upload", "principal_group_manage"]) {
  await page.context().addCookies([["kpool-mock-account-policy", "update"], ["kpool-mock-account-status", "active"], ["kpool-locale", locale], ["XSRF-TOKEN", "fixture-csrf"]].map(([name,value]) => ({ name,value,domain: "127.0.0.1",path: "/" })));
  await page.route("**/api/identity/auth/me", route => route.fulfill({ json: { ...identity, language: locale } }));
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ json: principal(actions) }));
}
for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280,390]) test(`${locale} ${width}px: create unpublished, validation retry, detail, list and paging`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 }); await prepare(page,locale);
  const t = dictionaries[locale].admin.advertisement; const text = t.records;
  let saved = false, posts = 0, untrusted = 0;
  await page.route("https://untrusted.example/**", route => { untrusted++; return route.abort(); });
  await page.route("**/api/advertisement/images?*", route => route.fulfill({ json: { images: [{ imageIdentifier: id, imageUrl: item.imageUrl, uploadedAt: item.startsAt }], nextCursor: null } }));
  await page.route(`**/api/advertisement/images/${id}`, route => route.fulfill({ contentType: "image/webp", body: webp }));
  await page.route("**/api/advertisement/advertisements?*", route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    return route.fulfill({ json: { advertisements: saved ? cursor ? [{ ...item, advertisementIdentifier: next, status: "active" }, { ...item, advertisementIdentifier: "55555555-5555-4555-8555-555555555555", status: "stopped" }] : [item] : [], nextCursor: saved && !cursor ? "next+cursor" : null } });
  });
  await page.route("**/api/advertisement/advertisements", route => {
    posts++; const payload = route.request().postDataJSON(); expect(payload.cpc).toBe(20); expect(payload.budget).toBe(1234); expect(payload.autoRenew).toBe(true); expect(payload).not.toHaveProperty("accountIdentifier"); expect(route.request().headers()["x-xsrf-token"]).toBe("fixture-csrf");
    if (posts === 1) return route.fulfill({ status: 422, json: {} });
    saved = true; return route.fulfill({ status: 201, json: { advertisementIdentifier: id } });
  });
  await page.route(`**/api/advertisement/advertisements/${id}`, route => route.fulfill({ json: item }));
  await page.goto("/admin/advertisement/advertisements");
  await expect(page.getByText(text.empty)).toBeVisible();
  await expect(page.getByRole("tab", { name: t.images.tab })).toBeVisible();
  await expect(page.getByRole("tab", { name: dictionaries[locale].admin.wikiPrincipalGroupManagementTab })).toBeVisible();
  await page.getByRole("link", { name: text.create }).click();
  for (const [label,value] of [[text.wiki,id],[text.destination,item.destinationUrl],[text.cpc,"0.20"],[text.budget,"12.34"],[text.starts,"2026-12-23T00:00"],[text.ends,"2026-12-24T00:00"]]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("radio").check(); await page.getByLabel(text.autoRenew).check();
  await expect(page.getByRole("img", { name: t.images.thumbnail })).toHaveJSProperty("naturalWidth",1);
  await page.getByRole("button", { name: text.save, exact: true }).click(); await expect(page.getByText(text.invalid)).toBeVisible();
  await expect(page.getByLabel(text.destination)).toHaveValue(item.destinationUrl);
  await page.getByRole("button", { name: text.save, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/advertisements/${id}$`));
  await expect(page.getByText(text.unpublished, { exact: true })).toBeVisible(); await expect(page.getByText(item.destinationUrl, { exact: true })).toBeVisible();
  await page.getByRole("heading", { name: text.detail }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`advertisement-${locale}-${width}.png`), fullPage: true });
  await page.getByRole("link", { name: text.back }).click(); await expect(page.getByRole("link", { name: id })).toBeVisible();
  await page.getByRole("button", { name: t.images.more }).click(); await expect(page.getByRole("link", { name: next })).toBeVisible(); await expect(page.getByText(text.stopped, { exact: true })).toBeVisible();
  expect(posts).toBe(2); expect(untrusted).toBe(0);
});
test("read-only direct detail, forbidden refetch and create denied", async ({ page }) => {
  await prepare(page,"ja",["advertisement_read"]); const t = dictionaries.ja.admin.advertisement.records;
  let status = 200, reads = 0;
  await page.route(`**/api/advertisement/advertisements/${id}`, route => { reads++; return route.fulfill({ status,json: status === 200 ? item : {} }); });
  await page.goto(`/admin/advertisement/advertisements/${id}`); await expect(page.getByText(item.destinationUrl)).toBeVisible(); await expect(page.getByRole("link", { name: t.create })).toHaveCount(0); await expect(page.getByRole("img", { name: dictionaries.ja.admin.advertisement.images.thumbnail })).toHaveCount(0);
  await page.goto("/admin/advertisement/advertisements/new"); await expect(page.getByText(t.createForbidden)).toBeVisible(); expect(reads).toBe(1);
  status = 403; await page.goto(`/admin/advertisement/advertisements/${id}`); await expect(page.getByText(t.forbidden)).toBeVisible(); await expect(page.getByText(item.destinationUrl)).toHaveCount(0);
});
