import {
  trafficReport,
  trafficWikiId,
  trafficWithState,
} from "../fixtures/analyzeTraffic";
import { test, expect, type Page } from "./fixtures";
import { appReport, wikiReport } from "../fixtures/analyzeReports";
const identity = {
  identityIdentifier: "11111111-1111-1111-1111-111111111111",
  identityName: "member",
  email: "member@example.com",
  language: "ja",
  profileImage: null,
  accountIdentifier: "22222222-2222-2222-2222-222222222222",
  accountPrincipalIdentifier: "33333333-3333-3333-3333-333333333333",
  accountPrincipalStatus: "active",
  siteManagementPrincipalStatus: "active",
  siteManagementPrincipalIdentifier: "44444444-4444-4444-4444-444444444444",
  siteManagementPrincipalCount: 2,
  siteManagementPolicies: [
    {
      policyIdentifier: "55555555-5555-4555-8555-555555555555",
      name: "Administrator",
      statements: [
        {
          effect: "allow",
          actions: ["principal-group:manage"],
          resourceTypes: ["principal_group"],
          condition: null,
        },
      ],
    },
  ],
  accountType: "individual",
  accountIdentityCount: 1,
  accountPolicies: [],
  originalAccount: null,
  delegationIdentifier: null,
  switchableAccounts: [],
  account: {
    accountIdentifier: "22222222-2222-2222-2222-222222222222",
    email: "member@example.com",
    type: "individual",
    name: "Member Account",
    status: "active",
    accountCategory: "general",
    phone: null,
    address: null,
  },
};
const principal = {
  principalIdentifier: "44444444-4444-4444-8444-444444444444",
  identityIdentifier: identity.identityIdentifier,
  status: "active",
  policies: [
    {
      policyIdentifier: "55555555-5555-4555-8555-555555555555",
      name: "General",
      statements: [
        {
          effect: "allow",
          actions: ["analysis:view"],
          resourceTypes: ["analysis"],
        },
      ],
    },
  ],
};
async function setup(page: Page) {
  await page.context().addCookies([
    { name: "kpool-locale", value: "ja", domain: "127.0.0.1", path: "/" },
    {
      name: "kpool-e2e-wiki-principal",
      value: "missing",
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
  await page.context().addCookies([
    {
      name: "kpool-e2e-site-management",
      value: "administrator",
      domain: "127.0.0.1",
      path: "/",
    },
  ]);
  await page.route("**/api/identity/auth/me", (route) =>
    route.fulfill({ json: identity }),
  );
  await page.route("**/api/wiki/principal/me", (route) =>
    route.fulfill({ status: 404, json: {} }),
  );
}

for (const mobile of [false, true])
  test(`Wiki traffic keyboard, period and summary regression ${mobile ? "mobile" : "desktop"}`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1600, height: 1000 },
    );
    await setup(page);
    await page.route("**/api/analyze/principal/me", (route) =>
      route.fulfill({ json: principal }),
    );
    await page.route(/\/api\/analyze\/(app|wiki)\/daily-summary/, (route) =>
      route.fulfill({
        json: route.request().url().includes("/app/") ? appReport : wikiReport,
      }),
    );
    await page.route("**/api/wiki/translation-set-master-search?*", (route) =>
      route.fulfill({
        json: {
          translationSetMasters:
            new URL(route.request().url()).searchParams.get("resourceType") ===
            "group"
              ? [
                  {
                    translationSetIdentifier:
                      "11111111-1111-4111-8111-111111111111",
                    resourceType: "group",
                    wikis: [
                      {
                        wikiIdentifier: trafficWikiId,
                        name: "TWICE",
                        slug: "gr-twice",
                        language: "ja",
                      },
                    ],
                  },
                ]
              : [],
        },
      }),
    );
    const queries: URL[] = [];
    let state: "normal" | "zero" | "not_collected" | "incomplete" | "denied" =
      "normal";
    await page.route("**/api/analyze/wiki/traffic?*", (route) => {
      queries.push(new URL(route.request().url()));
      return route.fulfill({
        status: state === "denied" ? 403 : 200,
        json:
          state === "denied"
            ? {}
            : state === "normal"
              ? trafficReport
              : trafficWithState(
                  state === "zero" ? "measured" : state,
                  state === "zero",
                ),
      });
    });
    await page.goto("/admin/analyze");
    await expect(
      page.getByRole("region", { name: "閲覧回数", exact: true }),
    ).toBeVisible();
    await page.getByLabel("開始日", { exact: true }).fill("2020-01-01");
    await page.getByLabel("終了日", { exact: true }).fill("2020-01-01");
    await page.getByRole("button", { name: "分析を取得", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "分析を取得", exact: true }),
    ).toBeEnabled();
    await page.getByRole("tab", { name: "サマリー", exact: true }).focus();
    await page.keyboard.press("ArrowRight");
    const traffic = page.getByRole("region", {
      name: "流入・遷移",
      exact: true,
    });
    await expect(traffic).toBeVisible();
    await expect(
      traffic.getByText("Wikiを1つ選択してください。", { exact: true }),
    ).toBeVisible();
    expect(queries).toHaveLength(0);
    await expect(traffic.getByLabel("開始日", { exact: true })).toHaveValue(
      "2020-01-01",
    );
    const select = traffic.getByRole("combobox", { name: "Wiki" });
    await select.fill("TWICE");
    await select.press("Enter");
    await expect(
      traffic.getByRole("option", { name: "TWICE ja", exact: true }),
    ).toBeVisible();
    await select.press("ArrowDown");
    await page.keyboard.press("Enter");
    await traffic
      .getByRole("button", { name: "分析を取得", exact: true })
      .click();
    const inbound = traffic.getByRole("region", {
      name: "流入元",
      exact: true,
    });
    const outbound = traffic.getByRole("region", {
      name: "遷移先",
      exact: true,
    });
    await expect(inbound).toBeVisible();
    await expect(inbound).toContainText("33.3%");
    await expect(outbound).toContainText("100.0%");
    await expect(outbound).toContainText(
      "ページ表示成功や離脱率を意味しません",
    );
    const wikiDetails = inbound
      .locator("summary")
      .filter({ hasText: "詳細: 他Wiki" });
    await wikiDetails.focus();
    await page.keyboard.press("Enter");
    await expect(
      inbound.getByText("Other Wiki (ko)", { exact: true }),
    ).toBeVisible();
    await inbound
      .locator("summary")
      .filter({ hasText: "詳細: その他外部サイト" })
      .click();
    await expect(
      inbound.getByText("example.org", { exact: true }),
    ).toBeVisible();
    const inBox = (await inbound.boundingBox())!;
    const outBox = (await outbound.boundingBox())!;
    expect(
      mobile ? outBox.y > inBox.y + inBox.height : outBox.x > inBox.x,
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: testInfo.outputPath(`traffic-${mobile ? "mobile" : "desktop"}.png`),
      fullPage: true,
    });
    await traffic.getByLabel("終了日", { exact: true }).fill("2020-01-02");
    await traffic
      .getByRole("button", { name: "分析を取得", exact: true })
      .click();
    await expect
      .poll(() => queries.at(-1)?.searchParams.get("to"))
      .toBe("2020-01-02");
    expect(queries.at(-1)?.searchParams.get("wikiIdentifier")).toBe(
      trafficWikiId,
    );
    expect(queries.at(-1)?.searchParams.has("translationSetIdentifier")).toBe(
      false,
    );
    await expect(traffic).toHaveAttribute("aria-busy", "false");
    for (const next of [
      "zero",
      "not_collected",
      "incomplete",
      "denied",
    ] as const) {
      state = next;
      await traffic
        .getByRole("button", { name: "分析を取得", exact: true })
        .click();
      await expect(traffic).toHaveAttribute("aria-busy", "false");
      if (next === "denied") {
        await expect(traffic.getByRole("alert")).toContainText("権限");
        await expect(inbound).toHaveCount(0);
      } else
        await expect(inbound).toContainText(
          next === "zero"
            ? "データなし"
            : next === "not_collected"
              ? "未取得"
              : "不完全",
        );
    }
    await page.getByRole("tab", { name: "サマリー", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "閲覧回数", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("終了日", { exact: true })).toHaveValue(
      "2020-01-02",
    );
  });
