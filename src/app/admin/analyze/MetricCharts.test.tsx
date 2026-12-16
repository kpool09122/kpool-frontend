import { analyzeApiTypes } from "@kpool/types";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { analyzeReportDictionaries } from "@/i18n/analyzeReports";
import { metric, wikiReport } from "../../../../tests/fixtures/analyzeReports";
import { CountryMetricChart, DailyMetricChart } from "./MetricCharts";
const report = (data: unknown) => {
  const result = analyzeApiTypes.schemas.MetricReport.safeParse(data);
  if (!result.success) throw result.error;
  return result.data;
};
const props = { name: "閲覧回数", report: report(metric), t: analyzeReportDictionaries.ja, locale: "ja", averageTime: false, showSubmitters: false };
afterEach(cleanup);
it("breaks the daily line at missing days while preserving measured zero and keyboard access", async () => {
  const { container } = render(<DailyMetricChart {...props} />);
  const path = container.querySelector(".recharts-line-curve")?.getAttribute("d") ?? "";
  expect(path.match(/M/g)).toHaveLength(2);
  expect(path).not.toContain("L");
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  const plot = screen.getByRole("application");
  fireEvent.keyDown(plot, { key: "ArrowRight" });
  await waitFor(() => expect(screen.getByText("2020-01-01")).toBeInTheDocument());
  fireEvent.keyDown(plot, { key: "ArrowRight" });
  await waitFor(() => expect(screen.getByText("2020-01-02")).toBeInTheDocument());
  expect(screen.getByText("—")).toBeInTheDocument();
  expect(screen.queryByTestId("daily-detail")).not.toBeInTheDocument();
  expect(screen.queryByText("計測済み")).not.toBeInTheDocument();
});
it("shows a full country ring for one positive country with exact large integer labels", () => {
  const { container } = render(<CountryMetricChart {...props} report={{ ...props.report, countries: [{ ...metric.countries[0], value: "9007199254740993.000000000" }] }} />);
  expect(screen.getByRole("button", { name: /日本.*9,007,199,254,740,993/ })).toBeInTheDocument();
  expect(container.querySelectorAll(".recharts-pie-sector")).toHaveLength(1);
});
const codes = ["AU", "CA", "CH", "DE", "ES", "FR", "GB", "IN", "KR", "US", "ZA", "JP"];

it("plots only the ten highest countries against the full breakdown without percentage labels", () => {
  const countries: typeof props.report.countries = [
    { ...metric.countries[0], country: null, value: "22" },
    ...codes.map((country, index) => ({ ...metric.countries[0], country, value: String(index + 1) })),
  ];
  const chart = (entries: typeof countries) => (
    <CountryMetricChart {...props} report={report({ ...metric, countries: entries })} />
  );
  const { container, rerender } = render(chart(countries));
  const sectorPaths = () => Array.from(
    container.querySelectorAll(".recharts-pie-sector path"),
    (path) => path.getAttribute("d"),
  );
  const allCountriesPaths = sectorPaths();
  expect(allCountriesPaths).toHaveLength(10);
  expect(screen.getAllByRole("button")).toHaveLength(10);
  expect(screen.queryByRole("button", { name: /\(AU\)|\(CA\)|国不明/ })).not.toBeInTheDocument();
  expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  fireEvent.focus(screen.getByRole("button", { name: /日本.*12/ }));
  expect(screen.queryByText(/%$/)).not.toBeInTheDocument();
  expect(screen.getAllByText("12")).toHaveLength(2);

  // Excluded values change the sector angles without adding wedges or legend entries.
  rerender(chart(countries.slice(1)));
  const knownCountriesPaths = sectorPaths();
  expect(knownCountriesPaths).toHaveLength(10);
  expect(knownCountriesPaths).not.toEqual(allCountriesPaths);
  rerender(chart(countries.slice(3)));
  expect(sectorPaths()).toHaveLength(10);
  expect(sectorPaths()).not.toEqual(knownCountriesPaths);
});

it("compares average times with bars and keeps unavailable averages missing", () => {
  const { container } = render(<CountryMetricChart {...props} averageTime report={report(wikiReport.engagementTime)} />);
  expect(container.querySelector(".recharts-pie")).not.toBeInTheDocument();
  expect(container.querySelector(".recharts-bar")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /\(KR\).*20 秒/ })).toBeInTheDocument();
});

it("ranks average engagement by time per viewer and shows only the top ten countries", () => {
  const countries = codes.map((country, index) => ({
    ...metric.countries[0],
    country,
    value: index < 2 ? "1000" : String(20 * index),
    denominator: index < 2 ? 1000 : 2,
  }));
  countries.push({ ...countries[0], country: "BR", value: "900", denominator: 0 });
  render(<CountryMetricChart {...props} averageTime report={report({ ...metric, countries })} />);
  expect(screen.getAllByRole("button")).toHaveLength(10);
  expect(screen.getByRole("button", { name: /日本.*110 秒/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /\(AU\)|\(CA\)|\(BR\)/ })).not.toBeInTheDocument();
});
