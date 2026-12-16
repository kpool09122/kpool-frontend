import { ArrowRight, BookOpen } from "lucide-react";
import { useId } from "react";
import type {
  TrafficDirectionReport,
  WikiTrafficReport,
} from "@/gateways/analyze/analyzeReports";
import type { AnalyzeReportDictionary } from "@/i18n/analyzeReports";
import { analysisCardClassName, analysisPanelClassName } from "./analysisCardStyles";
import { chartColors } from "./chartPresentation";
import { metricValue } from "./reportPresentation";

const trafficDirections = ["inbound", "outbound"] as const;
const trafficDirectionColors = {
  inbound: chartColors[0],
  outbound: chartColors[1],
};

type Direction = (typeof trafficDirections)[number];
type Category = TrafficDirectionReport["categories"][number];
type FlowProps = {
  report: WikiTrafficReport;
  t: AnalyzeReportDictionary;
  locale: string;
};

const rowHeight = 64;
const maxBandWidth = 52;
const bandGap = 3;
const zero = BigInt(0);

function rankActiveCategories(categories: Category[]): Category[] {
  return categories
    .map((category) => ({
      category,
      count: /^\d+$/.test(category.count) ? BigInt(category.count) : zero,
    }))
    .filter(({ count }) => count > zero)
    .sort((left, right) => left.count === right.count ? 0 : left.count > right.count ? -1 : 1)
    .map(({ category }) => category);
}

export function TrafficFlow({ report, t, locale }: FlowProps) {
  const categories = {
    inbound: rankActiveCategories(report.inbound.categories),
    outbound: rankActiveCategories(report.outbound.categories),
  };
  const height = Math.max(3, categories.inbound.length, categories.outbound.length) * rowHeight;

  return (
    <section aria-label={t.trafficFlow} className={analysisPanelClassName}>
      <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-lg font-semibold">{t.trafficFlow}</h2>
        <p className="text-xs tabular-nums text-text-muted">{report.from} – {report.to} (UTC)</p>
      </header>
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,0.24fr)_minmax(4rem,0.6fr)_minmax(0,0.24fr)_minmax(0,1fr)] grid-rows-[auto_auto_auto] sm:grid-cols-[minmax(0,1fr)_minmax(0,0.60fr)_minmax(6rem,0.74fr)_minmax(0,0.60fr)_minmax(0,1fr)]">
        {trafficDirections.map((direction) => (
          <FlowDirection
            key={direction}
            report={report[direction]}
            direction={direction}
            categories={categories[direction]}
            height={height}
            t={t}
            locale={locale}
          />
        ))}
        <div className={`${analysisCardClassName} z-10 col-start-3 row-start-2 flex min-h-28 flex-col items-center justify-center gap-1 self-center px-1 py-4 text-center shadow-sm sm:gap-2 sm:px-3 sm:py-6`}>
          <BookOpen aria-hidden="true" className="size-4 text-brand-primary sm:size-6" />
          <h3 className="max-w-full text-xs font-semibold wrap-anywhere sm:text-base">
            {report.wiki.displayName ?? report.wiki.wikiIdentifier}
          </h3>
          <p className="text-[0.65rem] text-text-muted sm:text-xs">
            {report.wiki.language ?? t.unresolvedLanguage}
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-1 border-t border-stroke-subtle pt-3 text-xs text-text-muted">
        <p>{t.trafficFlowScale} {t.trafficDenominator} {t.trafficRounding}</p>
        <p>{t.clickWarning}</p>
      </div>
    </section>
  );
}

function FlowDirection({ report, direction, categories, height, t, locale }: {
  report: TrafficDirectionReport;
  direction: Direction;
  categories: Category[];
  height: number;
  t: AnalyzeReportDictionary;
  locale: string;
}) {
  const inbound = direction === "inbound";
  const withDetails = categories.filter(({ breakdown }) => breakdown.length > 0);
  const measuredZero = report.availability === "measured" && report.denominator === "0";
  const status = report.availability === "measured"
    ? (measuredZero ? t.noData : null)
    : t[report.availability];
  const color = trafficDirectionColors[direction];

  return (
    <section
      aria-label={t[direction]}
      className={`row-span-3 row-start-1 grid min-w-0 grid-cols-subgrid grid-rows-subgrid ${inbound ? "col-span-2 col-start-1" : "col-span-2 col-start-4"}`}
    >
      <header className={`col-span-2 row-start-1 min-w-0 border-b pb-2 ${inbound ? "pr-2" : "pl-2 text-right"}`} style={{ borderColor: color }}>
        <h3 className={`flex items-center gap-1 text-sm font-semibold sm:text-base ${inbound ? "" : "justify-end"}`}>
          {!inbound ? <ArrowRight aria-hidden="true" className="size-3 shrink-0" style={{ color }} /> : null}
          {t[direction]}
          {inbound ? <ArrowRight aria-hidden="true" className="size-3 shrink-0" style={{ color }} /> : null}
        </h3>
        <p className="text-xs text-text-muted">{inbound ? t.inboundTotal : t.outboundTotal}</p>
        <p className="text-xl font-semibold wrap-anywhere tabular-nums sm:text-2xl">
          {metricValue(report.denominator, locale)}
        </p>
        {status ? <p role="status" className="text-xs text-text-muted">{status}</p> : null}
        {report.quality.length > 0 ? (
          <p className="text-xs wrap-anywhere text-text-muted">{t.quality} · {report.quality.join(", ")}</p>
        ) : null}
      </header>
      <ul className={`row-start-2 flex min-w-0 flex-col justify-center ${inbound ? "col-start-1" : "col-start-2"}`} aria-label={t.trafficValues}>
        {categories.map((category) => {
          const label = t.trafficCategories[category.category];
          return (
            <li key={category.category} className="flex min-w-0 items-center" style={{ height: rowHeight }}>
              <div
                className={`flex h-14 min-w-0 w-full flex-col justify-center border border-stroke-subtle bg-surface-base px-1.5 py-1 sm:px-3 ${inbound ? "rounded-l-lg border-r-2" : "rounded-r-lg border-l-2"}`}
                style={inbound ? { borderRightColor: color } : { borderLeftColor: color }}
              >
                <span className="line-clamp-2 text-[0.7rem] leading-tight font-semibold wrap-anywhere sm:text-sm" title={label}>{label}</span>
                <span className="text-[0.65rem] leading-tight wrap-anywhere tabular-nums text-text-muted sm:text-xs">
                  {metricValue(category.count, locale)} · {category.percentage === null ? "—" : `${category.percentage}%`}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <FlowBands
        direction={direction}
        categories={categories}
        height={height}
        measured={report.availability === "measured"}
      />
      <div className={`col-span-2 row-start-3 min-w-0 space-y-2 pt-2 text-xs sm:text-sm ${inbound ? "pr-2" : "pl-2"}`}>
        {report.availability === "incomplete" ? <p className="text-text-muted">{t.partialTraffic}</p> : null}
        {withDetails.map((category) => (
          <details key={category.category} className="border-t border-stroke-subtle pt-2">
            <summary className="cursor-pointer font-medium">{t.details}: {t.trafficCategories[category.category]}</summary>
            <ul className="mt-2 space-y-2 border-l border-stroke-subtle pl-2 text-text-muted">
              {category.breakdown.map((detail) => (
                <li key={detail.counterpart} className="flex flex-wrap justify-between gap-x-2 gap-y-1 wrap-anywhere">
                  <span>
                    {detail.wiki
                      ? `${detail.wiki.displayName ?? detail.wiki.wikiIdentifier} (${detail.wiki.language ?? t.unresolvedLanguage})`
                      : (detail.domain ?? (detail.counterpart || t.unresolvedCounterpart))}
                  </span>
                  <span className="tabular-nums">
                    {metricValue(detail.count, locale)} · {detail.percentage === null ? "—" : `${detail.percentage}%`}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  );
}

function FlowBands({ direction, categories, height, measured }: {
  direction: Direction;
  categories: Category[];
  height: number;
  measured: boolean;
}) {
  const gradient = useId();
  const inbound = direction === "inbound";
  const color = trafficDirectionColors[direction];
  const bands = categories
    .map((category, index) => ({
      key: category.category,
      y: (height - categories.length * rowHeight) / 2 + (index + 0.5) * rowHeight,
      width: Number(category.percentage) / 100 * maxBandWidth,
    }))
    .filter(({ width }) => measured && width > 0 && width <= maxBandWidth);
  const totalWidth = bands.reduce((sum, { width }) => sum + width, 0)
    + Math.max(0, bands.length - 1) * bandGap;
  let edge = (height - totalWidth) / 2;
  const paths = [];
  for (const { key, y, width } of bands) {
    const center = edge + width / 2;
    edge += width + bandGap;
    const start = inbound ? y : center;
    const end = inbound ? center : y;
    paths.push({ key, width, d: `M0,${start} C52,${start} 48,${end} 100,${end}` });
  }

  return (
    <svg
      aria-hidden="true"
      className={`row-start-2 block w-full ${inbound ? "col-start-2" : "col-start-1"}`}
      height={height}
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradient} gradientUnits="userSpaceOnUse" x1={0} x2={100} y1={0} y2={0}>
          <stop offset="0%" stopColor={color} stopOpacity={inbound ? 0.58 : 0.8} />
          <stop offset="100%" stopColor={color} stopOpacity={inbound ? 0.8 : 0.58} />
        </linearGradient>
      </defs>
      {paths.map(({ key, width, d }) => (
        <path
          key={key}
          d={d}
          fill="none"
          stroke={`url(#${gradient})`}
          strokeWidth={width}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}
