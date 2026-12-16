"use client";
import { analysisCardClassName } from "./analysisCardStyles";
import { CountryMetricChart, DailyMetricChart } from "./MetricCharts";
import { memo, useId } from "react";
import type { MetricReport } from "@/gateways/analyze/analyzeReports";
import type { AnalyzeReportDictionary } from "@/i18n/analyzeReports";
import { formatMetricValue, metricValue } from "./reportPresentation";
import { MetricChange } from "./MetricChange";

function MetricCardView({
  name,
  report,
  t,
  locale,
  averageTime = false,
  showSubmitters = false,
  totalLabel,
  country,
}: {
  name: string;
  report: MetricReport;
  t: AnalyzeReportDictionary;
  locale: string;
  averageTime?: boolean;
  showSubmitters?: boolean;
  totalLabel?: string;
  country?: string | null;
}) {
  const id = useId();
  const format = (value: string | null | undefined, denominator: number | null) =>
    formatMetricValue(value, locale, { averageTime, denominator, seconds: t.seconds });
  return (
    <section
      aria-labelledby={id}
      className={`${analysisCardClassName} space-y-2 p-3`}
    >
      <h4 id={id} className="font-semibold">
        {name}
      </h4>
      <dl className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
        <div>
          <dt>{totalLabel ?? (averageTime ? t.average : t.total)}</dt>
          <dd
            className="break-all text-xl font-semibold"
          >
            <span data-testid="metric-total">{format(report.total, report.denominator)}</span>
            <MetricChange comparison={report.comparison} t={t} locale={locale} />
          </dd>
        </div>
        {showSubmitters ? (
          <div>
            <dt>{t.submitters}</dt>
            <dd className="text-lg">
              <span data-testid="metric-submitters">{metricValue(report.actorCount, locale)}</span>
              <MetricChange comparison={report.comparison} actorCount t={t} locale={locale} />
            </dd>
          </div>
        ) : null}
      </dl>
      <div className="space-y-3">
        {country === undefined ? <div>
          <h5 className="text-sm font-semibold">{t.topCountries}</h5>
          <CountryMetricChart name={name} report={report} t={t} locale={locale} averageTime={averageTime} showSubmitters={showSubmitters} />
        </div> : null}
        <div>
          <h5 className="text-sm font-semibold">{t.trend}</h5>
          <DailyMetricChart name={name} report={report} t={t} locale={locale} averageTime={averageTime} showSubmitters={showSubmitters} />
        </div>
      </div>
    </section>
  );
}

export const MetricCard = memo(MetricCardView);
