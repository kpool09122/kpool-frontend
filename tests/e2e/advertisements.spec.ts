import { expect, test, type Page } from "./fixtures";
import { dictionaries } from "../../src/i18n/dictionaries";
import type { Locale } from "../../src/i18n/locales";
const actor = "11111111-1111-1111-1111-111111111111";
const account = "22222222-2222-2222-2222-222222222222";
const id = "33333333-3333-4333-8333-333333333333";
const next = "44444444-4444-4444-8444-444444444444";
const mobileImageIdentifier = "66666666-6666-4666-8666-666666666666";
const identity = { identityIdentifier: actor, identityName: "member", email: "member@example.com", language: "ja", accountIdentifier: account, accountPrincipalIdentifier: "33333333-3333-3333-3333-333333333333", accountPrincipalStatus: "active", accountIdentityCount: 2, accountType: "corporation", accountPolicies: [], siteManagementPrincipalStatus: "active", siteManagementPolicies: [], account: { accountIdentifier: account, name: "Member Account", email: "member@example.com", status: "active", type: "corporation", accountCategory: "general", phone: null, address: null }, originalAccount: null, delegationIdentifier: null, switchableAccounts: [] };
const principal = (actions: string[]) => ({ principalIdentifier: id, identityIdentifier: actor, status: "active", accountPrincipalCount: 2, policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions, resourceTypes: ["advertisement", "image", "principal_group"], condition: null }] }] });
const item = { advertisementIdentifier: id, wikiIdentifier: id, wikiName: "TWICE", imageIdentifier: id, imageUrl: "https://untrusted.example/never-request", mobileImageIdentifier, mobileImageUrl: "https://untrusted.example/never-request/mobile", cpc: 20, budget: 1234, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", status: "unpublished", destinationUrl: "https://example.com/campaign", autoRenew: true };
const webp = Buffer.from("UklGRjwAAABXRUJQVlA4IDAAAADQAQCdASoBAAEAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=", "base64");
async function prepare(page: Page, locale: Locale, actions = ["advertisement_read", "advertisement_create", "image_read", "image_upload", "principal_group_manage"]) {
  await page.clock.setFixedTime(new Date("2026-12-21T12:00:00Z"));
  await page.context().addCookies([["kpool-mock-account-policy", "update"], ["kpool-mock-account-status", "active"], ["kpool-locale", locale], ["XSRF-TOKEN", "fixture-csrf"]].map(([name,value]) => ({ name,value,domain: "127.0.0.1",path: "/" })));
  await page.route("**/api/identity/auth/me", route => route.fulfill({ json: { ...identity, language: locale } }));
  await page.route("**/api/advertisement/principal/me", route => route.fulfill({ json: principal(actions) }));
}
for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280,390]) test(`${locale} ${width}px: create unpublished, validation retry, detail, list and paging`, async ({ page }, testInfo) => {
  await page.setViewportSize({ width, height: 900 }); await prepare(page,locale);
  const t = dictionaries[locale].admin.advertisement; const text = t.records;
  let saved = false, posts = 0, untrusted = 0;
  await page.route("https://untrusted.example/**", route => { untrusted++; return route.abort(); });
  await page.route("**/api/wiki/translation-set-master-search?*", route => {
    const query = new URL(route.request().url()).searchParams;
    return route.fulfill({ json: {
      translationSetMasters: query.get("resourceType") === "group" && query.get("keyword") === "TWICE"
        ? [{ translationSetIdentifier: next, resourceType: "group", wikis: [{ wikiIdentifier: item.wikiIdentifier, name: "TWICE", slug: "gr-twice", language: locale }] }]
        : [],
    } });
  });
  await page.route("**/api/advertisement/images?*", route => route.fulfill({ json: {
    images: [
      { imageIdentifier: id, imageUrl: item.imageUrl, uploadedAt: item.startsAt },
      { imageIdentifier: mobileImageIdentifier, imageUrl: item.mobileImageUrl, uploadedAt: item.endsAt },
    ],
    nextCursor: null,
  } }));
  for (const imageIdentifier of [id, mobileImageIdentifier]) {
    await page.route(`**/api/advertisement/images/${imageIdentifier}`, route => route.fulfill({ contentType: "image/webp", body: webp }));
  }
  await page.route("**/api/advertisement/advertisements?*", route => {
    const cursor = new URL(route.request().url()).searchParams.get("cursor");
    return route.fulfill({ json: { advertisements: saved ? cursor ? [{ ...item, advertisementIdentifier: next, wikiName: "MISAMO", status: "active" }, { ...item, advertisementIdentifier: "55555555-5555-4555-8555-555555555555", status: "stopped" }] : [item] : [], nextCursor: saved && !cursor ? "next+cursor" : null } });
  });
  await page.route("**/api/advertisement/advertisements", route => {
    posts++; const payload = route.request().postDataJSON(); expect(payload.wikiIdentifier).toBe(item.wikiIdentifier); expect(payload.imageIdentifier).toBe(id); expect(payload.mobileImageIdentifier).toBe(mobileImageIdentifier); expect(payload.cpc).toBe(20); expect(payload.budget).toBe(1234); expect(payload.autoRenew).toBe(true); expect(payload).not.toHaveProperty("accountIdentifier"); expect(route.request().headers()["x-xsrf-token"]).toBe("fixture-csrf");
    if (posts === 1) return route.fulfill({ status: 422, json: { detail: text.validation.endBeforeStart } });
    saved = true; return route.fulfill({ status: 201, json: { advertisementIdentifier: id } });
  });
  await page.route(`**/api/advertisement/advertisements/${id}`, route => route.fulfill({ json: item }));
  await page.goto("/admin/advertisement/advertisements");
  await expect(page.getByText(text.empty)).toBeVisible();
  await expect(page.getByRole("tab", { name: t.images.tab })).toBeVisible();
  await expect(page.getByRole("tab", { name: dictionaries[locale].admin.wikiPrincipalGroupManagementTab })).toBeVisible();
  await page.getByRole("link", { name: text.create }).click();
  await expect(page.getByRole("group", { name: text.image, exact: true })).toBeVisible();
  const createHeader = page.getByRole("region", { name: text.createTitle, exact: true }).locator("header");
  const submit = createHeader.getByRole("button", { name: text.createDraft, exact: true });
  await expect(createHeader.getByRole("link", { name: text.back, exact: true }).or(submit)).toHaveText([text.back, text.createDraft]);
  const wikiSearch = page.getByRole("combobox", { name: text.targetWiki });
  await wikiSearch.fill("TWICE");
  await wikiSearch.press("Enter");
  await page.getByRole("option", { name: `TWICE ${locale}` }).click();
  await expect(page.getByLabel(text.starts, { exact: true })).toHaveAttribute("step", "60");
  await expect(page.getByLabel(text.ends, { exact: true })).toHaveAttribute("step", "60");
  const startsAt = page.getByLabel(text.starts, { exact: true });
  const endsAt = page.getByLabel(text.ends, { exact: true });
  await expect(endsAt).toBeDisabled();
  await startsAt.fill("2026-12-20T00:00");
  expect(await startsAt.evaluate(input => (input as HTMLInputElement).validity.rangeUnderflow)).toBe(true);
  await startsAt.fill("2026-12-23T00:00");
  await expect(endsAt).toHaveAttribute("min", "2026-12-23T00:01");
  await expect(endsAt).toHaveAttribute("max", "2027-01-23T00:00");
  await endsAt.fill("2026-12-23T00:00");
  expect(await endsAt.evaluate(input => (input as HTMLInputElement).validity.rangeUnderflow)).toBe(true);
  await endsAt.fill("2027-01-23T00:01");
  expect(await endsAt.evaluate(input => (input as HTMLInputElement).validity.rangeOverflow)).toBe(true);
  for (const [label,value] of [[text.destination,item.destinationUrl],[text.cpc,"0.20"],[text.budget,"12.34"],[text.starts,"2026-12-23T00:00"],[text.ends,"2026-12-24T00:00"]]) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("radio", { name: text.desktopImage }).first().check();
  await expect(submit).toBeDisabled();
  const mobile = page.getByRole("radio", { name: text.mobileImage }).last();
  await mobile.check();
  await page.getByLabel(text.autoRenew).check();
  await expect(page.getByRole("img", { name: t.images.thumbnail })).toHaveCount(2);
  await expect(page.getByRole("img", { name: t.images.thumbnail }).first()).toHaveJSProperty("naturalWidth",1);
  await submit.click();
  await expect(page.getByRole("region", { name: text.createTitle, exact: true }).getByRole("alert")).toHaveText(text.validation.endBeforeStart);
  await expect(page.getByLabel(text.destination)).toHaveValue(item.destinationUrl);
  await expect(wikiSearch).toHaveValue("TWICE");
  await expect(mobile).toBeChecked();
  await submit.click();
  await expect(page).toHaveURL(new RegExp(`/advertisements/${id}$`));
  await expect(page.getByRole("heading", { name: item.wikiName })).toBeVisible();
  await expect(page.getByText(id, { exact: true })).toHaveCount(0);
  await expect(page.getByText(text.unpublished, { exact: true })).toBeVisible(); await expect(page.getByText(item.destinationUrl, { exact: true })).toBeVisible();
  const detail = page.getByRole("region", { name: text.detail, exact: true });
  await expect(detail.getByRole("img", { name: t.images.thumbnail })).toHaveCount(0);
  await expect(detail.getByText(text.desktopImage, { exact: true })).toHaveCount(0);
  await expect(detail.getByText(text.mobileImage, { exact: true })).toHaveCount(0);
  await page.getByRole("heading", { name: text.detail }).scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath(`advertisement-${locale}-${width}.png`), fullPage: true });
  await page.getByRole("link", { name: text.backToList }).click(); await expect(page.getByRole("link", { name: item.wikiName })).toHaveAttribute("href", `/admin/advertisement/advertisements/${id}`);
  await expect(page.getByRole("row", { name: new RegExp(item.wikiName) }).getByRole("cell")).toHaveCount(5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: t.images.more }).click(); await expect(page.getByRole("link", { name: "MISAMO" })).toHaveAttribute("href", `/admin/advertisement/advertisements/${next}`); await expect(page.getByText(text.stopped, { exact: true })).toBeVisible();
  expect(posts).toBe(2); expect(untrusted).toBe(0);
});
test("read-only direct detail, forbidden refetch and create denied", async ({ page }) => {
  await prepare(page,"ja",["advertisement_read"]); const t = dictionaries.ja.admin.advertisement.records;
  let status = 200, reads = 0;
  await page.route(`**/api/advertisement/advertisements/${id}`, route => { reads++; return route.fulfill({ status,json: status === 200 ? item : {} }); });
  await page.goto(`/admin/advertisement/advertisements/${id}`); await expect(page.getByText(item.destinationUrl)).toBeVisible(); await expect(page.getByRole("link", { name: t.create })).toHaveCount(0); await expect(page.getByRole("img", { name: dictionaries.ja.admin.advertisement.images.thumbnail })).toHaveCount(0);
  const readsBeforeCreate = reads;
  expect(readsBeforeCreate).toBeGreaterThan(0);
  await page.goto("/admin/advertisement/advertisements/new"); await expect(page.getByText(t.createForbidden)).toBeVisible(); expect(reads).toBe(readsBeforeCreate);
  await page.goto(`/admin/advertisement/advertisements/new?duplicateFrom=${id}`); await expect(page.getByText(t.createForbidden)).toBeVisible(); expect(reads).toBe(readsBeforeCreate);
  status = 403; await page.goto(`/admin/advertisement/advertisements/${id}`); await expect(page.getByText(t.forbidden)).toBeVisible(); await expect(page.getByText(item.destinationUrl)).toHaveCount(0);
});

for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280,390]) test(`${locale} ${width}px: leave edit without saving, save conflict retry, delete cancellation and confirmation`, async ({ page }, testInfo) => {
 await page.setViewportSize({ width, height: 900 });
 await prepare(page, locale, ["advertisement_read", "advertisement_update", "advertisement_delete", "image_read"]);
 await page.clock.setFixedTime(new Date("2026-12-24T12:00:00Z"));
 const text = dictionaries[locale].admin.advertisement.records;
 let current = { ...item }, patches = 0, deletes = 0, removed = false, lists = 0;
 // Existing selections need not appear in the first page of the image library.
 await page.route("**/api/advertisement/images?*", route => route.fulfill({ json: { images: [{ imageIdentifier: next, imageUrl: item.imageUrl, uploadedAt: item.startsAt }], nextCursor: null } }));
 await page.route("**/api/advertisement/images/*", route => route.fulfill({ contentType: "image/webp", body: webp }));
 await page.route("**/api/advertisement/advertisements?*", route => { lists++; return route.fulfill({ json: { advertisements: removed ? [] : [current], nextCursor: null } }); });
 await page.route(`**/api/advertisement/advertisements/${id}`, route => {
  const method = route.request().method();
  if (method === "PATCH") {
   patches++; const payload = route.request().postDataJSON();
   expect(payload).not.toHaveProperty("wikiIdentifier"); expect(payload).not.toHaveProperty("accountIdentifier");
   expect(payload.imageIdentifier).toBe(item.imageIdentifier); expect(payload.mobileImageIdentifier).toBe(item.mobileImageIdentifier);
   expect(payload.startsAt).toBe(item.startsAt); expect(payload.endsAt).toBe(item.endsAt);
   if (patches === 1) return route.fulfill({ status: 409, json: {} });
   current = { ...current, ...payload };
   return route.fulfill({ json: { ...payload, advertisementIdentifier: id, wikiIdentifier: item.wikiIdentifier, status: "unpublished" } });
  }
  if (method === "DELETE") { deletes++; removed = true; return route.fulfill({ status: 204 }); }
  return route.fulfill({ json: current });
 });
 await page.goto("/admin/advertisement/advertisements"); await page.getByRole("link", { name: "TWICE", exact: true }).click();
 const header = page.getByRole("region", { name: text.detail, exact: true }).locator("header").filter({ has: page.getByRole("heading", { name: text.detail, exact: true }) });
 const headerActions = header.getByRole("link", { name: text.backToList, exact: true })
  .or(header.getByRole("button", { name: text.edit, exact: true }))
  .or(header.getByRole("button", { name: text.delete, exact: true }));
 await expect(headerActions).toHaveText([text.backToList, text.edit, text.delete]);
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
 await page.getByRole("button", { name: text.edit, exact: true }).click();
 const editor = page.getByRole("region", { name: text.editTitle, exact: true });
 const editHeader = editor.locator("header");
 const save = editHeader.getByRole("button", { name: text.save, exact: true });
 await expect(editHeader.getByRole("heading", { name: text.editTitle, exact: true })).toBeVisible();
 await expect(editHeader.getByRole("link", { name: text.backToList, exact: true }).or(save)).toHaveText([text.backToList, text.save]);
 await expect(editor.locator(":scope > form")).toBeVisible();
 await expect(editor.getByLabel(text.starts, { exact: true })).toHaveAttribute("step", "60");
 await expect(editor.getByLabel(text.ends, { exact: true })).toHaveAttribute("step", "60");
 await expect(editor.getByLabel(text.ends, { exact: true })).toHaveAttribute("min", /T\d{2}:\d{2}$/);
 await expect(editor.getByLabel(text.ends, { exact: true })).toHaveAttribute("max", /T\d{2}:\d{2}$/);
 await expect(page.getByLabel(text.destination)).toHaveValue(item.destinationUrl);
 const wikiSearch = editor.getByRole("combobox", { name: text.targetWiki });
 await expect(wikiSearch).toHaveValue(item.wikiName);
 await expect(wikiSearch).toBeDisabled();
 await expect(page.getByRole("button", { name: text.cancel, exact: true })).toHaveCount(0);
 await page.getByLabel(text.destination).fill("https://unsaved.example.com");
 await page.getByRole("link", { name: text.backToList, exact: true }).click();
 await expect(page).toHaveURL(/\/admin\/advertisement\/advertisements$/);
 expect(patches).toBe(0);
 await page.getByRole("link", { name: "TWICE", exact: true }).click();
 await page.getByRole("button", { name: text.edit, exact: true }).click();
 await expect(page.getByLabel(text.destination)).toHaveValue(item.destinationUrl);
 await page.getByLabel(text.destination).fill("https://updated.example.com");
 await expect(page.getByRole("radio")).toHaveCount(2);
 const imagePicker = editor.getByRole("group", { name: text.image, exact: true });
 await expect(imagePicker.getByRole("img", { name: dictionaries[locale].admin.advertisement.images.thumbnail })).toHaveCount(1);
 await expect(editor.locator("figcaption")).toHaveCount(0);
 await save.click(); await expect(page.getByText(text.conflict)).toBeVisible();
 await expect(page.getByLabel(text.destination)).toHaveValue("https://updated.example.com");
 await save.click();
 await expect(page.getByText("https://updated.example.com", { exact: true })).toBeVisible();
 const beforeReturn = lists;
 await page.getByRole("link", { name: text.backToList }).click();
 await expect.poll(() => lists).toBeGreaterThan(beforeReturn); await page.getByRole("link", { name: "TWICE", exact: true }).click();
 await expect(page.getByText("https://updated.example.com", { exact: true })).toBeVisible();
 await page.getByRole("button", { name: text.delete, exact: true }).click();
 await expect(page.getByRole("dialog")).toContainText(text.deleteDescription);
 await page.getByRole("button", { name: text.cancel, exact: true }).click(); expect(deletes).toBe(0);
 await expect(page.getByRole("button", { name: text.delete, exact: true })).toBeFocused();
 await page.getByRole("button", { name: text.delete, exact: true }).click();
 await expect(page.getByRole("dialog")).not.toContainText(item.wikiName);
 await expect(page.getByRole("dialog")).not.toContainText(current.destinationUrl);
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
 await page.screenshot({ path: testInfo.outputPath(`advertisement-delete-${locale}-${width}.png`), fullPage: true });
 const beforeDelete = lists;
 await page.getByRole("button", { name: text.deleteConfirm, exact: true }).click();
 await expect(page).toHaveURL(/\/admin\/advertisement\/advertisements$/);
 await expect(page.getByText(text.empty, { exact: true })).toBeVisible();
 expect(lists).toBeGreaterThan(beforeDelete); expect(patches).toBe(2); expect(deletes).toBe(1);
});

for (const locale of ["ja", "en", "ko"] as const) for (const width of [1280,390]) test(`${locale} ${width}px: duplicate into an editable new unpublished advertisement`, async ({ page }, testInfo) => {
 await page.setViewportSize({ width, height: 900 }); await prepare(page, locale);
 const text = dictionaries[locale].admin.advertisement.records;
 let posts = 0; let payload: Record<string, unknown> = {};
 const source = { ...item, status: "active" };
 const targetWiki = { wikiIdentifier: next, name: "MISAMO", slug: "gr-misamo", language: locale };
 await page.route("**/api/wiki/translation-set-master-search?*", route => {
  const query = new URL(route.request().url()).searchParams;
  return route.fulfill({ json: {
   translationSetMasters: query.get("resourceType") === "group" && query.get("keyword") === targetWiki.name
    ? [{ translationSetIdentifier: next, resourceType: "group", wikis: [targetWiki] }]
    : [],
  } });
 });
 // The reused assets need not appear on the first page; native radio validation must not block saving.
 await page.route("**/api/advertisement/images?*", route => route.fulfill({ json: { images: [{ imageIdentifier: next, imageUrl: item.imageUrl, uploadedAt: item.startsAt }], nextCursor: null } }));
 await page.route("**/api/advertisement/images/*", route => route.fulfill({ contentType: "image/webp", body: webp }));
 await page.route(`**/api/advertisement/advertisements/${id}`, route => {
  expect(route.request().method()).toBe("GET"); return route.fulfill({ json: source });
 });
 await page.route("**/api/advertisement/advertisements", route => {
  expect(route.request().method()).toBe("POST"); posts++; payload = route.request().postDataJSON();
  expect(payload).toEqual({ wikiIdentifier: targetWiki.wikiIdentifier, imageIdentifier: id, mobileImageIdentifier, destinationUrl: "https://changed.example.com", cpc: 20, budget: 1234, startsAt: item.startsAt, endsAt: item.endsAt, autoRenew: true });
  return route.fulfill({ status: 201, json: { advertisementIdentifier: next } });
 });
 await page.route(`**/api/advertisement/advertisements/${next}`, route => route.fulfill({ json: { ...source, ...payload, advertisementIdentifier: next, wikiName: targetWiki.name, status: "unpublished" } }));
 await page.goto(`/admin/advertisement/advertisements/${id}`);
 await page.getByRole("link", { name: text.duplicate, exact: true }).click();
 await expect(page).toHaveURL(new RegExp(`/new\\?duplicateFrom=${id}$`));
 const editor = page.getByRole("region", { name: text.createTitle, exact: true });
 const wikiSearch = editor.getByRole("combobox", { name: text.targetWiki });
 await expect(wikiSearch).toHaveValue("");
 await expect(wikiSearch).toBeEnabled();
 const submit = editor.getByRole("button", { name: text.createDraft });
 await expect(submit).toBeDisabled();
 await expect(editor.getByLabel(text.destination)).toHaveValue(item.destinationUrl);
 const thumbnails = editor.getByRole("img", { name: dictionaries[locale].admin.advertisement.images.thumbnail });
 await expect(thumbnails).toHaveCount(1);
 await expect(thumbnails).toHaveJSProperty("naturalWidth", 1);
 await expect(editor.getByLabel(text.cpc)).toHaveValue("0.20"); await expect(editor.getByLabel(text.budget)).toHaveValue("12.34");
 await expect(editor.getByLabel(text.starts, { exact: true })).not.toHaveValue(""); await expect(editor.getByLabel(text.autoRenew)).toBeChecked();
 expect(posts).toBe(0);
 await editor.getByLabel(text.destination).fill("https://changed.example.com");
 await editor.getByRole("heading").scrollIntoViewIfNeeded();
 expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
 await page.screenshot({ path: testInfo.outputPath(`duplicate-${locale}-${width}.png`), fullPage: true });
 await wikiSearch.fill(targetWiki.name);
 await wikiSearch.press("Enter");
 await page.getByRole("option", { name: `${targetWiki.name} ${locale}` }).click();
 await submit.click();
 await expect(page).toHaveURL(new RegExp(`/advertisements/${next}$`));
 await expect(page.getByText(text.unpublished, { exact: true })).toBeVisible(); expect(posts).toBe(1);
 await page.goto(`/admin/advertisement/advertisements/${id}`);
 await expect(page.getByText(item.destinationUrl, { exact: true })).toBeVisible();
 await expect(page.locator("span").getByText(text.active, { exact: true })).toBeVisible();
});
