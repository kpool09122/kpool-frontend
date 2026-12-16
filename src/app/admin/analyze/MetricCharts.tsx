"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { MetricReport } from "@/gateways/analyze/analyzeReports";
import type { AnalyzeReportDictionary } from "@/i18n/analyzeReports";
import { countryName, formatMetricValue, metricValue } from "./reportPresentation";
import { chartColors, chartValue, trendDomain } from "./chartPresentation";
import { createCountryRanks } from "./countryRanks";

type ChartProps = {
  name: string;
  report: MetricReport;
  t: AnalyzeReportDictionary;
  locale: string;
  averageTime: boolean;
  showSubmitters: boolean;
};
const countryChartLimit = 10;
const dailyChartHeight = 208;
const tooltipClass = "rounded-xl border border-stroke-subtle bg-surface-raised px-4 py-3 text-sm shadow-lg";
const tooltipIndex = (value: string | number | null | undefined) => value == null ? null : Number.isInteger(Number(value)) ? Number(value) : null;

type BreakdownRow = {
  key: string | null;
  label: string;
  value: string | null;
  denominator: number | null;
  actorCount?: string | null;
};

type BreakdownChartProps = Omit<ChartProps, "report"> & {
  rows: BreakdownRow[];
  label: string;
  emptyMessage: string;
  onSelect?: (key: string | null) => void;
  showShare?: boolean;
  pieTotal?: number;
};

export function CountryMetricChart(props: ChartProps) {
  const { report, locale, t, averageTime } = props;
  const countries = report.countries;
  const ranks = createCountryRanks(report, averageTime);
  const displayed = countries
    .flatMap((row) => {
      const rank = row.country === null ? undefined : ranks.get(row.country);
      return rank === undefined ? [] : [{ row, rank }];
    })
    .sort((left, right) => left.rank - right.rank)
    .slice(0, countryChartLimit)
    .map(({ row }) => row);
  const pieTotal = averageTime ? undefined : countries.reduce(
    (total, row) => total + (chartValue(row.value, row.denominator, false) ?? 0),
    0,
  );
  return <BreakdownMetricChart {...props}
    rows={displayed.map((row) => ({ ...row, key: row.country, label: countryName(row.country, locale, t) }))}
    label={t.countries} emptyMessage={t.noCountries} showShare={false} pieTotal={pieTotal} />;
}

export function BreakdownMetricChart({ name, rows: entries, label, emptyMessage, t, locale, averageTime, showSubmitters, onSelect, showShare = true, pieTotal }: BreakdownChartProps) {
  const [selected, setSelected] = useState<string | null>();
  const rows = entries.map((row) => ({ ...row, number: chartValue(row.value, row.denominator, averageTime) }))
    .sort((a, b) => (b.number ?? -1) - (a.number ?? -1))
    .map((row, index) => ({ ...row, fill: row.key === null ? "#94a3b8" : chartColors[index % chartColors.length] }));
  const sum = rows.reduce((total, row) => total + (row.number ?? 0), 0);
  const current = rows.find((row) => row.key === selected);
  const format = (value: string | null, denominator: number | null) => formatMetricValue(value, locale, { averageTime, denominator, seconds: t.seconds });
  if (!rows.length) return <p className="py-2 text-sm text-text-muted">{emptyMessage}</p>;
  const sectors = rows.filter((row) => (row.number ?? 0) > 0);
  const fullPie = pieTotal ?? sum;
  const visibleSweep = fullPie > 0 ? 360 * Math.min(sum / fullPie, 1) : 0;
  const paddingAngle = sectors.length > 1 ? Math.min(2, visibleSweep / (3 * sectors.length)) : 0;
  const centerNumber = current ? current.number ?? 0 : sum;
  const share = fullPie > 0 ? centerNumber / fullPie : 0;
  const centerValue = showShare && rows.some((row) => row.number !== null)
    ? share.toLocaleString(locale, { style: "percent", maximumFractionDigits: 1 })
    : format(current?.value ?? null, current?.denominator ?? null);
  const select = (row: BreakdownRow) => {
    setSelected(row.key);
    onSelect?.(row.key);
  };
  const tip = (index: string | number | null | undefined) => {
    const row = rows[tooltipIndex(index) ?? -1];
    return row ? <div className={tooltipClass}><p className="text-text-muted">{row.label}</p><p className="mt-1 font-semibold tabular-nums">{format(row.value, row.denominator)}</p></div> : null;
  };
  return (
    <div className="mt-2 space-y-2" role="region" aria-label={`${name}: ${label}`}>
      {averageTime ? (
        <ResponsiveContainer width="100%" height={Math.max(144, rows.length * 30)} minWidth={0} initialDimension={{ width: 400, height: 180 }}>
          <BarChart data={rows} layout="vertical" margin={{ left: 0, right: 16, top: 8, bottom: 0 }} accessibilityLayer>
            <CartesianGrid horizontal={false} stroke="var(--color-stroke-subtle)" strokeDasharray="3 3" />
            <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "currentColor" }} />
            <YAxis dataKey="label" type="category" width={110} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "currentColor" }} />
            <Tooltip cursor={{ fill: "var(--color-surface-raised)" }} content={({ active, activeIndex }) => active ? tip(activeIndex) : null} />
            <Bar dataKey="number" radius={[0, 5, 5, 0]} maxBarSize={16} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      ) : null}
      <div className={averageTime ? undefined : "grid items-center gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]"}>
        {!averageTime ? (
          <div className="relative mx-auto size-40 max-w-full">
            <span aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-full border-[18px] border-stroke-subtle" />
            <ResponsiveContainer width="100%" height="100%" minWidth={0} initialDimension={{ width: 160, height: 160 }}>
              <PieChart accessibilityLayer>
                <Pie data={sectors} dataKey="number" nameKey="label"
                  innerRadius="67.5%" outerRadius="90%" paddingAngle={paddingAngle}
                  cornerRadius={3} stroke="none" startAngle={90} endAngle={90 - visibleSweep} isAnimationActive={false}
                  onMouseEnter={(_, index) => setSelected(sectors[index].key)}
                  onClick={(_, index) => select(sectors[index])} />
              </PieChart>
            </ResponsiveContainer>
            {current || showShare ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-center">
                <span className="max-w-24 truncate text-xs text-text-muted">{current?.label ?? name}</span>
                <strong className="max-w-24 break-all text-sm tabular-nums">
                  {centerValue}
                </strong>
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="@container min-w-0">
          <ul className="grid min-w-0 gap-x-1 @min-[18rem]:grid-cols-2">
            {rows.map((row) => <li key={row.key ?? "unknown"} className="min-w-0">
              <button type="button" onClick={() => select(row)} onPointerEnter={() => setSelected(row.key)} onFocus={() => setSelected(row.key)}
                aria-pressed={selected === row.key} className={`flex w-full items-center justify-between gap-1.5 rounded-lg px-1.5 py-1.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-brand-primary ${selected === row.key ? "bg-surface-base" : ""}`}>
                <span className="flex min-w-0 items-center gap-1.5"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: row.fill }} /><span className="truncate" title={row.label}>{row.label}</span></span>
                <span className="shrink-0 font-semibold tabular-nums">{format(row.value, row.denominator)}</span>
              </button>
            </li>)}
          </ul>
        </div>
      </div>
      {current && showSubmitters ? <p role="status" className="text-sm text-text-muted">
        {t.submitters}: {metricValue(current.actorCount, locale)}
      </p> : null}
    </div>
  );
}

export function DailyMetricChart({ name, report, t, locale, averageTime }: Omit<ChartProps, "report"> & { report: Pick<MetricReport, "days"> }) {
  const rows = report.days.map((row) => ({ ...row, number: chartValue(row.value, row.denominator, averageTime) }));
  if (!rows.length) return <p className="py-2 text-sm text-text-muted">{t.noDays}</p>;
  const domain = trendDomain(rows.map((row) => row.number), averageTime);
  const format = (value: string | null, denominator: number | null) => formatMetricValue(value, locale, { averageTime, denominator, seconds: t.seconds });
  return (
    <div className="mt-2 min-w-0" role="region" aria-label={`${name}: ${t.trend}`}>
      <ResponsiveContainer width="100%" height={dailyChartHeight} minWidth={0} initialDimension={{ width: 400, height: dailyChartHeight }}>
        <LineChart data={rows} margin={{ left: 0, right: 16, top: 16, bottom: 8 }} accessibilityLayer>
          <CartesianGrid vertical={false} stroke="var(--color-stroke-subtle)" strokeDasharray="3 3" />
          <XAxis dataKey="day" axisLine={false} tickLine={false} minTickGap={36} tickMargin={10}
            tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(day: string) => day.slice(5).replace("-", "/")} />
          <YAxis domain={domain} allowDataOverflow allowDecimals={averageTime} width={72} tickCount={5} axisLine={false} tickLine={false}
            tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(value: number) => value.toLocaleString(locale, {
              notation: domain[1] >= 1e7 && domain[1] - domain[0] > domain[1] * 0.1 ? "compact" : "standard", maximumFractionDigits: averageTime ? 2 : 0,
            })} />
          <Tooltip filterNull={false} cursor={{ stroke: "#94a3b8", strokeDasharray: "4 4" }} content={({ active, activeIndex }) => {
            const row = rows[tooltipIndex(activeIndex) ?? -1];
            return active && row ? <div className={tooltipClass}><p className="text-text-muted">{row.day}</p><p className="mt-1 font-semibold tabular-nums">{format(row.value, row.denominator)}</p></div> : null;
          }} />
          <Line type="linear" dataKey="number" name={name} connectNulls={false} stroke="#0d9488" strokeWidth={2.5}
            dot={rows.length <= 45 ? { r: 3, strokeWidth: 0, fill: "#0d9488" } : false} activeDot={{ r: 5, fill: "#0d9488", stroke: "var(--color-surface-raised)", strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>

    </div>
  );
}
