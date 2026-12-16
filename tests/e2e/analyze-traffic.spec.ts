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

const trafficDays = ["2020-01-01", "2020-01-02", "2020-01-03"] as const;

function reportForDays(to: string) {
  const days = trafficDays.filter((day) => day <= to);
  const series = (direction: "inbound" | "outbound", dailyCounts: number[]) => {
    const source = trafficReport[direction];
    const counts = dailyCounts.slice(0, days.length);
    const scale = counts.reduce((sum, count) => sum + count, 0);
    return {
      ...source,
      denominator: String(Number(source.denominator) * scale),
      categories: source.categories.map((category) => ({
        ...category,
        count: String(Number(category.count) * scale),
        breakdown: category.breakdown.map((detail) => ({
          ...detail,
          count: String(Number(detail.count) * scale),
        })),
      })),
      days: days.map((day, index) => ({
        ...source.days[0],
        day,
        denominator: String(Number(source.denominator) * counts[index]),
      })),
    };
  };
  return {
    ...trafficReport,
    to,
    inbound: series("inbound", [28, 19, 34]),
    outbound: series("outbound", [21, 28, 24]),
  };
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
      const url = new URL(route.request().url());
      queries.push(url);
      return route.fulfill({
        status: state === "denied" ? 403 : 200,
        json:
          state === "denied"
            ? {}
            : state === "normal"
              ? reportForDays(url.searchParams.get("to") ?? trafficReport.to)
              : trafficWithState(
                  state === "zero" ? "measured" : state,
                  state === "zero",
                ),
      });
    });
    await page.goto("/admin/analyze");
    await expect(
      page.getByRole("region", { name: "国別の地球儀", exact: true }),
    ).toBeVisible();
    await page.getByLabel("開始日", { exact: true }).fill("2020-01-01");
    await page.getByLabel("終了日", { exact: true }).fill("2020-01-03");
    await page.getByRole("button", { name: "分析を取得", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "分析を取得", exact: true }),
    ).toBeEnabled();
    await page.getByRole("tab", { name: "サマリー", exact: true }).focus();
    await expect(page.getByRole("heading", { name: "分析レポート", exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "閲覧回数: 日別推移" })).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    const detailsTab = page.getByRole("tab", { name: "詳細", exact: true });
    await expect(detailsTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "分析レポート", exact: true })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "閲覧回数: 日別推移" })).toBeVisible();
    await expect(page.getByRole("tabpanel", { name: "詳細", exact: true }).locator("details")).toHaveCount(0);
    await expect(page.getByLabel("終了日", { exact: true })).toHaveValue("2020-01-03");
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
    const trend = traffic.getByRole("region", { name: "閲覧数の日別推移", exact: true });
    await expect(trend.locator("path.recharts-line-curve")).toHaveCount(1);
    await expect(inbound.getByText("閲覧数", { exact: true })).toBeVisible();
    await expect(outbound.getByText("遷移先へのクリック数", { exact: true })).toBeVisible();
    await expect(traffic.getByText(/計測した|計測済み/)).toHaveCount(0);
    await expect(inbound).toBeVisible();
    await expect(inbound.getByText("0件の分類", { exact: true })).toHaveCount(0);
    await expect(inbound.getByText("検索 · Bing", { exact: true })).toHaveCount(0);
    await expect(inbound).toContainText("33.3%");
    await expect(outbound).toContainText("100.0%");
    const flow = traffic.getByRole("region", { name: "トラフィックの流れ", exact: true });
    await expect(flow.getByText(/帯の太さは/)).toContainText("丸めにより合計が100%にならない");
    await expect(flow.getByText(/ページ表示成功や離脱率を意味しません/)).toBeVisible();
    await expect(flow.locator("summary").filter({ hasText: "日付（UTC） · 計測状態" })).toHaveCount(0);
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
    const inboundBands = inbound.locator("path[stroke-width]");
    const outboundBands = outbound.locator("path[stroke-width]");
    await expect(inboundBands).toHaveCount(3);
    await expect(outboundBands).toHaveCount(1);
    await expect(outbound.locator("linearGradient")).toHaveAttribute("gradientUnits", "userSpaceOnUse");
    const inboundWidth = Number(await inboundBands.first().getAttribute("stroke-width"));
    const outboundWidth = Number(await outboundBands.first().getAttribute("stroke-width"));
    expect(inboundWidth / outboundWidth).toBeCloseTo(0.333, 3);

    const inBox = (await inbound.boundingBox())!;
    const wiki = traffic.getByRole("heading", { name: "TWICE", exact: true });
    const wikiBox = (await wiki.boundingBox())!;
    const outBox = (await outbound.boundingBox())!;
    expect(inBox.x + inBox.width).toBeLessThan(wikiBox.x);
    expect(wikiBox.x + wikiBox.width).toBeLessThan(outBox.x);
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
      } else {
        await expect(inboundBands).toHaveCount(0);
        await expect(outboundBands).toHaveCount(0);
        await expect(inbound).toContainText(
          next === "zero"
            ? "データなし"
            : next === "not_collected"
              ? "未取得"
              : "不完全",
        );
      }
    }
    await page.getByRole("tab", { name: "サマリー", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "国別の地球儀", exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("終了日", { exact: true })).toHaveValue(
      "2020-01-02",
    );
  });
