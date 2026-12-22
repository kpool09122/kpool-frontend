import { expect, test, type Page } from "./fixtures";
import { dictionaries } from "../../src/i18n/dictionaries";
import type { Locale } from "../../src/i18n/locales";
const actor = "11111111-1111-1111-1111-111111111111";
const account = "22222222-2222-2222-2222-222222222222";
const id = "33333333-3333-3333-3333-333333333333";
const identity = { identityIdentifier: actor, identityName: "member", email: "member@example.com", language: "ja", accountIdentifier: account, accountPrincipalIdentifier: id, accountPrincipalStatus: "active", accountIdentityCount: 2, accountType: "corporation", accountPolicies: [], siteManagementPrincipalStatus: "active", siteManagementPolicies: [], account: { accountIdentifier: account, name: "Member Account", email: "member@example.com", status: "active", type: "corporation", accountCategory: "general", phone: null, address: null }, originalAccount: null, delegationIdentifier: null, switchableAccounts: [] };
const principal = (actions = ["image_read", "image_upload"]) => ({ principalIdentifier: id, identityIdentifier: actor, status: "active", accountPrincipalCount: 2, policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions, resourceTypes: [actions.includes("principal_group_manage") ? "principal_group" : "image"], condition: null }] }] });
const image = { imageIdentifier: id, imageUrl: "https://untrusted.example/never-request", uploadedAt: "2026-12-21T00:00:00Z" };
const webp = Buffer.from("UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoBAAEAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=", "base64");
async function prepare(page: Page, locale: Locale) {
  await page.context().addCookies([
    ...[["kpool-mock-account-policy", "update"], ["kpool-mock-account-status", "active"], ["kpool-locale", locale], ["XSRF-TOKEN", "fixture-csrf"]].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: "/" })),
  ]);
  await page.route("**/api/identity/auth/me", route => route.fulfill({ json: { ...identity, language: locale } }));
}
for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280, 390]) test(`${locale} ${width}px: activation, image upload retry, authoritative list and private thumbnail`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 }); await prepare(page, locale);
  const t = dictionaries[locale].admin.advertisement;
  let croppedBase64 = "";
  let active = false, saved = false, uploads = 0, lists = 0, untrusted = 0;
  await page.route("https://untrusted.example/**", route => { untrusted++; return route.abort(); });
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ status: active ? 200 : 404, json: active ? principal() : {} }));
  await page.route("**/api/advertisement/activation", route => { active = true; return route.fulfill({ status: 201, json: { principalIdentifier: id, identityIdentifier: actor } }); });
  await page.route("**/api/advertisement/images?*", route => { lists++; return route.fulfill({ json: { images: saved ? [image] : [], nextCursor: null } }); });
  await page.route("**/api/advertisement/images", async route => {
    uploads++; expect(route.request().headers()["x-xsrf-token"]).toBe("fixture-csrf"); expect(route.request().postDataJSON()).toEqual({ base64EncodedImage: croppedBase64 });
    if (uploads === 1) return route.fulfill({ status: 500, json: {} });
    saved = true; return route.fulfill({ status: 201, json: image });
  });
  await page.route(`**/api/advertisement/images/${id}`, route => route.fulfill({ contentType: "image/webp", body: webp }));
  await page.goto("/admin/advertisement/images");
  await page.getByRole("button", { name: t.activate, exact: true }).click();
  await expect(page.getByRole("tab", { name: t.images.tab })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(t.images.empty)).toBeVisible();
  await page.getByRole("button", { name: t.images.upload, exact: true }).click();
  const dialog = page.getByRole("dialog");
  const picker = dialog.getByRole("button").filter({ hasText: t.images.chooseOrDrop });
  await expect(picker.getByText(t.images.guidance, { exact: true })).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription(t.images.guidance);
  await expect(dialog.getByLabel(t.images.file)).toHaveAccessibleDescription(t.images.guidance);
  const source = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 160;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#3a6487";
    context.fillRect(0, 0, 320, 160);
    return canvas.toDataURL().split(",")[1];
  });
  const chooser = page.waitForEvent("filechooser");
  await picker.click();
  await (await chooser).setFiles({ name: "banner.png", mimeType: "image/png", buffer: Buffer.from(source, "base64") });
  await expect(dialog.getByRole("button", { name: t.images.submit, exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: t.images.cropper.confirm, exact: true }).click();
  const preview = dialog.getByRole("img", { name: t.images.preview });
  await expect(preview).toHaveJSProperty("naturalWidth", 256);
  await expect(preview).toHaveJSProperty("naturalHeight", 128);
  croppedBase64 = (await preview.getAttribute("src"))!.split(",")[1];
  expect(croppedBase64).not.toBe(source);
  expect(uploads).toBe(0);
  await expect(dialog.getByRole("img", { name: t.images.preview })).toBeVisible();
  await dialog.getByRole("button", { name: t.images.submit, exact: true }).click(); await expect(dialog.getByText(t.images.uploadFailed)).toBeVisible();
  await expect(dialog.getByRole("img", { name: t.images.preview })).toBeVisible();
  await dialog.getByRole("button", { name: t.images.submit, exact: true }).click(); await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: t.images.upload, exact: true })).toBeFocused();
  const thumbnail = page.getByRole("img", { name: t.images.thumbnail });
  await expect(thumbnail).toBeVisible(); await expect(thumbnail).toHaveJSProperty("naturalWidth", 1);
  expect(uploads).toBe(2); expect(lists).toBe(2); expect(untrusted).toBe(0);
  await expect(page).toHaveURL(/\/admin\/advertisement\/images$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`images-${locale}-${width}.png`), fullPage: true });
});
for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280, 390]) test(`${locale} ${width}px: image deletion confirmation, cancel, conflict and success`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 }); await prepare(page, locale);
  const t = dictionaries[locale].admin.advertisement.images;
  let deleted = false, deletes = 0, lists = 0;
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ json: principal(["image_read", "image_delete"]) }));
  await page.route("**/api/advertisement/images?*", route => { lists++; return route.fulfill({ json: { images: deleted ? [] : [image], nextCursor: null } }); });
  await page.route(`**/api/advertisement/images/${id}`, route => {
    if (route.request().method() !== "DELETE") return route.fulfill({ contentType: "image/webp", body: webp });
    deletes++; expect(route.request().headers()["x-xsrf-token"]).toBe("fixture-csrf");
    if (deletes === 1) return route.fulfill({ status: 409, json: { code: "image_in_use" } });
    deleted = true; return route.fulfill({ status: 204 });
  });
  await page.goto("/admin/advertisement/images");
  const trigger = page.getByRole("button", { name: t.delete, exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: t.deleteTitle });
  await expect(dialog).toHaveAccessibleDescription(t.deleteDescription);
  await expect(dialog.getByRole("img", { name: t.thumbnail })).toHaveJSProperty("naturalWidth", 1);
  await expect(dialog.getByRole("button", { name: t.deleteCancel })).toBeFocused();
  expect(deletes).toBe(0);
  await dialog.getByRole("button", { name: t.deleteCancel }).click();
  await expect(dialog).toHaveCount(0); await expect(trigger).toBeFocused(); expect(deletes).toBe(0);
  await trigger.click(); await dialog.getByRole("button", { name: t.delete, exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText(t.imageInUse);
  await page.screenshot({ path: testInfo.outputPath(`delete-conflict-${locale}-${width}.png`), fullPage: true });
  await dialog.getByRole("button", { name: t.delete, exact: true }).click();
  await expect(dialog).toHaveCount(0); await expect(page.getByText(t.empty)).toBeVisible();
  await expect(page.getByRole("heading", { name: t.tab, exact: true })).toBeFocused();
  expect(deletes).toBe(2); expect(lists).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
for (const actions of [[], ["principal_group_manage"], ["image_read"]]) test(`direct URL permission boundary ${actions.join() || "none"}`, async ({ page }) => {
  await prepare(page, "ja"); const t = dictionaries.ja.admin.advertisement.images;
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ json: principal(actions) }));
  let reads = 0;
  await page.route("**/api/advertisement/images**", route => { reads++; return route.fulfill({ json: { images: [], nextCursor: null } }); });
  await page.goto("/admin/advertisement/images");
  if (actions.includes("image_read")) {
    await expect(page.getByText(t.empty)).toBeVisible(); expect(reads).toBe(1); await expect(page.getByRole("button", { name: t.delete, exact: true })).toHaveCount(0); await expect(page.getByRole("button", { name: t.upload, exact: true })).toHaveCount(0);
  } else {
    await expect(page.getByRole("tab", { name: t.tab })).toHaveCount(0);
    if (actions.includes("principal_group_manage")) await expect(page.getByText(t.forbidden)).toBeVisible();
    else await expect(page).toHaveURL(/\/admin\/wiki\/editing$/);
    expect(reads).toBe(0);
  }
});
