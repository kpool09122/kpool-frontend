import { test, expect, type Page } from "./fixtures";

const wikiEvents = (page: Page) => page.evaluate(() => {
  const queue = (window as Window & { dataLayer?: Array<Record<string, unknown>> }).dataLayer ?? [];
  return queue.filter((event) => event.event === "wiki_page_view" || event.event === "wiki_link_click");
});

test("public Wiki views survive client navigation and exclude editing while GTM is blocked", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const url = `http://127.0.0.1:${process.env.E2E_PORT ?? "3100"}`;
  await page.context().addCookies([
    { name: "kpool-mock-account-status", value: "active", url },
    { name: "kpool-locale", value: "en", url },
    { name: "kpool-e2e-wiki-principal", value: "basic", url },
  ]);
  await page.goto("/ja/wiki/gr-twice?utm_source=analytics-e2e");
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(1);
  expect((await wikiEvents(page))[0]).toMatchObject({
    wiki_id: "gr-twice", wiki_translation_set_id: "translation-set-gr-twice",
    wiki_language: "ja", wiki_type: "group", analytics_schema_version: 2,
    entry_utm_source: null, entry_utm_medium: null, referrer_wiki_id: null,
  });
  expect((await wikiEvents(page))[0].page_location).not.toContain("?");

  // Opening content rerenders the page but is not another view.
  await page.getByTestId("section-toggle-sec-twice-overview").click();
  await expect(page.getByTestId("section-sec-twice-overview")).toHaveAttribute("open", "");
  expect((await wikiEvents(page)).filter((event) => event.event === "wiki_page_view")).toHaveLength(1);

  await page.getByRole("link", { name: "セクションを編集: Overview" }).click();
  await expect(page).toHaveURL(/\/wiki\/gr-twice\/edit\?resourceType=group$/);
  await expect.poll(() => page.evaluate(() => (window as Window & { dataLayer?: Array<Record<string, unknown>> }).dataLayer?.filter((event) => event.event === "app_page_view").length ?? 0)).toBe(1);
  const boundary = await page.evaluate(() => (window as Window & { dataLayer?: Array<Record<string, unknown>> }).dataLayer ?? []);
  const end = boundary.findIndex((event) => event.event === "analytics_page_end" && event.wiki_id === "gr-twice");
  const editor = boundary.findIndex((event) => event.event === "app_page_view");
  expect(end).toBeGreaterThan(-1);
  expect(editor).toBeGreaterThan(end);
  expect(boundary[editor]).toMatchObject({ wiki_id: null, wiki_translation_set_id: null, wiki_language: null, page_title: "k-pool" });
  expect((await wikiEvents(page)).filter((event) => event.event === "wiki_page_view")).toHaveLength(1);
  await page.goBack();
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(2);
  await page.goForward();
  await expect(page).toHaveURL(/\/edit\?resourceType=group$/);
  await page.goBack();
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(3);
});

test("external entrance and same-tab Wiki navigation keep immediate IDs across history and reload", async ({ page }) => {
  await page.goto("/ja/wiki/gr-twice?utm_source=google&utm_medium=organic&token=private#private", { referer: "https://www.google.com/search?q=private" });
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(1);
  expect((await wikiEvents(page))[0]).toMatchObject({ referrer_host: "www.google.com", entry_utm_source: "google", entry_utm_medium: "organic" });
  // Use the real client-navigation search control; body links intentionally open new tabs.
  await page.route("**/api/wiki/public-wikis?**", (route) => route.fulfill({ json: {
    status: "success", data: { wikis: [{ wikiIdentifier: "tl-nayeon", name: "NAYEON", slug: "tl-nayeon", language: "ja" }] },
  } }));
  await page.getByRole("button", { name: "Wikiを検索", exact: true }).click();
  await page.getByRole("combobox", { name: "Wikiを検索" }).fill("NAYEON");
  await page.getByRole("option", { name: "NAYEON" }).click();
  await expect(page).toHaveURL(/\/ja\/wiki\/tl-nayeon$/);
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(2);
  const views = (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view");
  expect(views[1]).toMatchObject({ referrer_wiki_id: "gr-twice", entry_utm_source: null, entry_utm_medium: null, page_referrer: expect.stringMatching(/\/ja\/wiki\/gr-twice$/) });
  await page.goBack();
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(3);
  expect((await wikiEvents(page)).filter((event) => event.event === "wiki_page_view")[2].referrer_wiki_id).toBe(views[1].wiki_id);
  await page.goForward();
  await expect.poll(async () => (await wikiEvents(page)).filter((event) => event.event === "wiki_page_view").length).toBe(4);
  expect(JSON.stringify(await wikiEvents(page))).not.toContain("private");
  await page.reload();
  await expect.poll(async () => (await wikiEvents(page)).length).toBe(1);
  expect((await wikiEvents(page))[0]).toMatchObject({ referrer_wiki_id: null, entry_utm_source: null });
});

// Fixture anchors exercise the actual delegated DOM boundary, not real external services.
test("public Wiki captures unannotated external/internal fixture anchors including middle clicks", async ({ page, context }) => {
  await context.route("https://example.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<title>External fixture</title>" }));
  await page.goto("/ja/wiki/gr-twice");
  await expect.poll(async () => (await wikiEvents(page)).length).toBe(1);
  await page.locator('a[data-wiki-link-placement="body"]').first().evaluate((anchor) => {
    for (const [name, href] of [["External fixture", "https://example.com/news?token=private#private"], ["Internal fixture", "/contact?token=private"], ["Anchor fixture", "#fixture-section"]]) {
      const link = document.createElement("a");
      link.textContent = name;
      link.href = href;
      if (name !== "Anchor fixture") link.target = "_blank";
      anchor.parentElement!.append(link);
    }
  });
  for (const button of ["left", "middle"] as const) {
    const opened = context.waitForEvent("page");
    await page.getByRole("link", { name: "External fixture", exact: true }).click({ button });
    await (await opened).close();
  }
  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Internal fixture", exact: true }).click();
  await (await opened).close();
  await page.getByRole("link", { name: "Anchor fixture", exact: true }).click();
  await expect.poll(async () => (await wikiEvents(page)).length).toBe(4);
  const clicks = (await wikiEvents(page)).filter((event) => event.event === "wiki_link_click");
  expect(clicks.slice(0, 2)).toEqual([0, 1].map(() => expect.objectContaining({ link_type: "external", link_host: "example.com", link_path: "/news", target_wiki_id: null, link_placement: "other" })));
  expect(clicks[2]).toMatchObject({ link_type: "internal", link_host: null, link_path: "/contact" });
  expect(JSON.stringify(await wikiEvents(page))).not.toContain("private");
});

test("a body Wiki link records the source and preserves its new-tab behavior", async ({ page, context }) => {
  await page.goto("/ja/wiki/gr-twice");
  await expect.poll(async () => (await wikiEvents(page)).length).toBe(1);
  const link = page.locator('a[data-wiki-link-placement="body"]').first();
  const path = new URL((await link.getAttribute("href"))!, page.url()).pathname;
  await expect(link).toHaveAttribute("target", "_blank");
  const opened = context.waitForEvent("page");
  await link.click();
  const destination = await opened;
  await expect.poll(async () => (await wikiEvents(page)).length).toBe(2);
  expect((await wikiEvents(page))[1]).toMatchObject({
    event: "wiki_link_click", wiki_id: "gr-twice", wiki_type: "group",
    analytics_schema_version: 2, link_type: "wiki", link_host: null,
    link_placement: "body", link_path: path, target_wiki_id: null,
  });
  expect(page.url()).toMatch(/\/ja\/wiki\/gr-twice$/);
  await destination.close();
});
