import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import {
  appReport,
  wikiReport,
} from "../../../../tests/fixtures/analyzeReports";
import {
  trafficReport,
  trafficWikiId,
  trafficWithState,
} from "../../../../tests/fixtures/analyzeTraffic";
import { AnalyzeTabs } from "./AnalyzeTabs";
const mocks = vi.hoisted(() => ({
  fetch: vi.fn(),
  search: vi.fn(),
  locale: "ja" as "ja" | "en" | "ko",
}));
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } =
    await vi.importActual<typeof import("react")>("react");
  return {
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(
          (notify) => {
            window.addEventListener("popstate", notify);
            return () => window.removeEventListener("popstate", notify);
          },
          () => window.location.search,
          () => "",
        ),
      ),
  };
});
const replaceState = window.history.replaceState.bind(window.history);
vi.mock("@/gateways/wiki/translationSetMasterSearchBrowserApi", () => ({
  fetchAllTranslationSetMasterSearch: (...args: unknown[]) =>
    mocks.search(...args),
}));
const candidate = {
  translationSetIdentifier: "11111111-1111-4111-8111-111111111111",
  resourceType: "group",
  wikis: [
    {
      wikiIdentifier: trafficWikiId,
      name: "TWICE",
      slug: "gr-twice",
      language: "ja",
    },
    {
      wikiIdentifier: "66666666-6666-4666-8666-666666666666",
      name: "TWICE EN",
      slug: "gr-twice-en",
      language: "en",
    },
  ],
  displayWiki: { name: "TWICE", slug: "gr-twice", language: "ja" },
};
vi.mock("../AdminProvider", () => ({
  useAdmin: () => ({
    t: dictionaries[mocks.locale].admin,
    locale: mocks.locale,
  }),
}));
vi.mock("@/gateways/support/browserApiFetch", () => ({
  browserApiFetch: (...args: unknown[]) => mocks.fetch(...args),
}));
const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AnalyzeTabs scope="account-a" version={1} />
    </QueryClientProvider>,
  );
beforeEach(() => {
  mocks.locale = "ja";
  replaceState(null, "", "/admin/analyze");
  // Next's native-history integration notifies useSearchParams without navigation.
  vi.spyOn(window.history, "replaceState").mockImplementation(
    (data, unused, url) => {
      replaceState(data, unused, url);
      window.dispatchEvent(new PopStateEvent("popstate"));
    },
  );
  mocks.search
    .mockReset()
    .mockResolvedValue({ translationSetMasters: [candidate] });
  mocks.fetch
    .mockReset()
    .mockImplementation(async (url: string) =>
      Response.json(url.includes("/app/") ? appReport : wikiReport),
    );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  replaceState(null, "", "/");
});
it("starts on summary and shares its applied period with the single-Wiki traffic tab", async () => {
  show();
  await screen.findByRole("region", { name: "国別の地球儀" });
  fireEvent.change(screen.getByLabelText("開始日"), {
    target: { value: "2020-01-01" },
  });
  fireEvent.change(screen.getByLabelText("終了日"), {
    target: { value: "2020-01-02" },
  });
  fireEvent.click(screen.getByRole("button", { name: "分析を取得" }));
  fireEvent.mouseDown(screen.getByRole("tab", { name: "流入・遷移" }), {
    button: 0,
    ctrlKey: false,
  });
  expect(screen.getByText("Wikiを1つ選択してください。")).toBeInTheDocument();
  expect(screen.getByLabelText("開始日")).toHaveValue("2020-01-01");
  expect(
    mocks.fetch.mock.calls.filter(([url]) => url.includes("/traffic")),
  ).toHaveLength(0);
});

const trafficUrl = `/admin/analyze?analyzeTab=traffic&from=2020-01-01&to=2020-01-01&trafficWiki=${trafficWikiId}`;
const openTraffic = () => {
  replaceState(null, "", trafficUrl);
  return show();
};
it("selects a language-specific Wiki, not a translation set, and displays API percentages and full-denominator breakdowns", async () => {
  mocks.fetch.mockResolvedValue(Response.json(trafficReport));
  replaceState(
    null,
    "",
    "/admin/analyze?analyzeTab=traffic&from=2020-01-01&to=2020-01-01&translationSetIdentifier=11111111-1111-4111-8111-111111111111&language=ko",
  );
  show();
  fireEvent.change(screen.getByRole("combobox", { name: "Wiki" }), {
    target: { value: "TWICE" },
  });
  fireEvent.click(screen.getByRole("button", { name: "検索" }));
  fireEvent.click(await screen.findByRole("option", { name: "TWICE ja" }));
  fireEvent.click(screen.getByRole("button", { name: "分析を取得" }));
  const inbound = await screen.findByRole("region", {
    name: "流入元",
  });
  expect(inbound).toHaveTextContent("33.3%");
  expect(inbound).toHaveTextContent("Other Wiki (ko)");
  expect(inbound).toHaveTextContent("example.org");
  const flow = screen.getByRole("region", { name: "トラフィックの流れ" });
  expect(within(flow).getByText(/帯の太さ/)).toHaveTextContent("親分類比ではありません");
  expect(within(flow).queryByText("日付（UTC） · 計測状態")).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "遷移先" })).toHaveTextContent(
    "100.0%",
  );
  const url = new URL(mocks.fetch.mock.calls.at(-1)![0], "http://localhost");
  expect(url.searchParams.get("wikiIdentifier")).toBe(trafficWikiId);
  expect(url.searchParams.has("translationSetIdentifier")).toBe(false);
  expect(url.searchParams.has("language")).toBe(false);
  expect(mocks.fetch.mock.calls.at(-1)![1].signal).toBeInstanceOf(AbortSignal);
  fireEvent.mouseDown(screen.getByRole("tab", { name: "サマリー" }), {
    button: 0,
  });
  expect(screen.getByLabelText("言語")).toHaveValue("ko");
});
it.each([401, 403, 400, 422, 503])(
  "distinguishes HTTP %i from data availability",
  async (status) => {
    mocks.fetch.mockResolvedValue(Response.json({}, { status }));
    openTraffic();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      status === 401
        ? "認証"
        : status === 403
          ? "権限"
          : [400, 422].includes(status)
            ? "条件が不正"
            : "取得に失敗",
    );
    expect(
      screen.queryByRole("region", { name: "流入元" }),
    ).not.toBeInTheDocument();
  },
);
it.each(["measured", "not_collected", "incomplete"] as const)(
  "distinguishes %s from zero and API failure",
  async (availability) => {
    mocks.fetch.mockResolvedValue(
      Response.json(
        trafficWithState(availability, availability === "measured"),
      ),
    );
    openTraffic();
    const inbound = await screen.findByRole("region", {
      name: "流入元",
    });
    const t = dictionaries.ja.admin.analyze.report;
    expect(inbound).toHaveTextContent(availability === "measured" ? t.noData : t[availability]);
    expect(inbound).not.toHaveTextContent(/ · \d+(\.\d+)?%/);
    if (availability === "incomplete")
      expect(inbound).toHaveTextContent("sampled");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  },
);
it("removes old results on period change and ignores an out-of-order response", async () => {
  let release!: (value: Response) => void;
  let signal: AbortSignal | undefined;
  mocks.fetch.mockImplementationOnce(
    (_url: string, options: { signal: AbortSignal }) => {
      signal = options.signal;
      return new Promise<Response>((resolve) => {
        release = resolve;
      });
    },
  );
  openTraffic();
  await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
  expect(screen.getByText("レポートを取得しています…")).toBeInTheDocument();
  mocks.fetch.mockResolvedValue(
    Response.json({
      ...trafficReport,
      wiki: { ...trafficReport.wiki, displayName: "New result" },
    }),
  );
  fireEvent.change(screen.getByLabelText("終了日"), {
    target: { value: "2020-01-02" },
  });
  fireEvent.click(screen.getByRole("button", { name: "分析を取得" }));
  await screen.findByText(/New result/);
  expect(signal?.aborted).toBe(true);
  await act(async () => {
    release(
      Response.json({
        ...trafficReport,
        wiki: { ...trafficReport.wiki, displayName: "Stale result" },
      }),
    );
  });
  expect(screen.queryByText(/Stale result/)).not.toBeInTheDocument();
  expect(screen.getByText(/New result/)).toBeInTheDocument();
});
it("refetch failure replaces a successful report rather than keeping stale numbers", async () => {
  mocks.fetch.mockResolvedValue(Response.json(trafficReport));
  openTraffic();
  await screen.findByRole("region", { name: "流入元" });
  mocks.fetch.mockResolvedValue(Response.json({}, { status: 403 }));
  fireEvent.click(screen.getByRole("button", { name: "分析を取得" }));
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("region", { name: "流入元" }),
  ).not.toBeInTheDocument();
});
it("rejects invalid URL filters and overlong periods without fetching", async () => {
  replaceState(
    null,
    "",
    trafficUrl.replace("from=2020-01-01", "from=2018-01-01"),
  );
  show();
  expect(screen.getByRole("alert")).toHaveTextContent("最大6か月");
  expect(mocks.fetch).not.toHaveBeenCalled();
});

it.each(["ja", "en", "ko"] as const)(
  "renders only nonzero traffic categories in %s",
  async (locale) => {
    mocks.locale = locale;
    mocks.fetch.mockResolvedValue(Response.json(trafficReport));
    openTraffic();
    const t = dictionaries[locale].admin.analyze.report;
    const inbound = await screen.findByRole("region", {
      name: t.inbound,
    });
    const categories = within(inbound).getByRole("list", { name: t.trafficValues });
    for (const category of trafficReport.inbound.categories) {
      const label = t.trafficCategories[category.category];
      if (category.count === "0") {
        expect(categories).not.toHaveTextContent(label);
      } else {
        expect(categories).toHaveTextContent(label);
      }
    }
    const flow = screen.getByRole("region", { name: t.trafficFlow });
    expect(within(flow).getByText(`${t.trafficFlowScale} ${t.trafficDenominator} ${t.trafficRounding}`)).toBeVisible();
  },
);
it("cancels old Wiki results when the selected Wiki changes", async () => {
  let release!: (response: Response) => void;
  mocks.fetch.mockImplementationOnce(
    () =>
      new Promise<Response>((resolve) => {
        release = resolve;
      }),
  );
  openTraffic();
  await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
  mocks.fetch.mockResolvedValue(
    Response.json({
      ...trafficReport,
      wiki: { ...trafficReport.wiki, displayName: "Current Wiki" },
    }),
  );
  act(() =>
    window.history.replaceState(
      null,
      "",
      trafficUrl.replace(trafficWikiId, "66666666-6666-4666-8666-666666666666"),
    ),
  );
  await screen.findByText(/Current Wiki/);
  await act(async () =>
    release(
      Response.json({
        ...trafficReport,
        wiki: { ...trafficReport.wiki, displayName: "Old Wiki" },
      }),
    ),
  );
  expect(screen.queryByText(/Old Wiki/)).not.toBeInTheDocument();
});
it("does not reuse results across account/session scope and cancels the old request", async () => {
  let release!: (response: Response) => void;
  let oldSignal: AbortSignal | undefined;
  const client = new QueryClient();
  const view = (scope: string, version: number) => (
    <QueryClientProvider client={client}>
      <AnalyzeTabs scope={scope} version={version} />
    </QueryClientProvider>
  );
  replaceState(null, "", trafficUrl);
  mocks.fetch.mockImplementationOnce(
    (_url: string, options: { signal: AbortSignal }) => {
      oldSignal = options.signal;
      return new Promise<Response>((resolve) => {
        release = resolve;
      });
    },
  );
  const rendered = render(view("account-a", 1));
  await waitFor(() => expect(mocks.fetch).toHaveBeenCalledTimes(1));
  mocks.fetch.mockResolvedValue(
    Response.json({
      ...trafficReport,
      wiki: { ...trafficReport.wiki, displayName: "Account B result" },
    }),
  );
  rendered.rerender(view("account-b", 2));
  await screen.findByText(/Account B result/);
  expect(oldSignal?.aborted).toBe(true);
  await act(async () =>
    release(
      Response.json({
        ...trafficReport,
        wiki: { ...trafficReport.wiki, displayName: "Account A secret" },
      }),
    ),
  );
  expect(screen.queryByText(/Account A secret/)).not.toBeInTheDocument();
});
it("keeps unresolved Wiki identifiers and unsafe-looking domains as plain text", async () => {
  const inbound = structuredClone(trafficReport.inbound);
  inbound.categories[0].breakdown[0].wiki = {
    wikiIdentifier: trafficWikiId,
    displayName: null,
    language: null,
  };
  inbound.categories[14].breakdown[0].domain = "javascript:alert(1)";
  mocks.fetch.mockResolvedValue(Response.json({ ...trafficReport, inbound }));
  openTraffic();
  const region = await screen.findByRole("region", {
    name: "流入元",
  });
  expect(region).toHaveTextContent(`${trafficWikiId} (言語不明)`);
  expect(region).toHaveTextContent("javascript:alert(1)");
  expect(region.querySelectorAll("a, iframe, img, script")).toHaveLength(0);
});

it("labels count/percentage and preserves authoritative decimal strings without recalculation", async () => {
  const inbound = structuredClone(trafficReport.inbound);
  inbound.denominator = "9007199254740993";
  inbound.categories[0].count = "9007199254740993";
  inbound.categories[0].percentage = "99.9";
  mocks.fetch.mockResolvedValue(Response.json({ ...trafficReport, inbound }));
  openTraffic();
  const region = await screen.findByRole("region", { name: "流入元" });
  expect(within(region).getByRole("list", { name: "件数 · 割合" })).toBeInTheDocument();
  expect(region).toHaveTextContent("9,007,199,254,740,993 · 99.9%");
});
