import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { WikiTrafficReport } from "@/gateways/analyze/analyzeReports";
import type { AnalyzeReportDictionary } from "@/i18n/analyzeReports";
import { analysisCardClassName } from "./analysisCardStyles";
import { chartColors, chartValue } from "./chartPresentation";
import { metricValue } from "./reportPresentation";
import { TrafficFlow } from "./TrafficFlow";

type OverviewProps = {
  report: WikiTrafficReport;
  t: AnalyzeReportDictionary;
  locale: string;
};

export function TrafficOverview({ report, t, locale }: OverviewProps) {
  return (
    <div className="space-y-4">
      <TrafficFlow report={report} t={t} locale={locale} />
      <TrafficTrend report={report} t={t} locale={locale} />
    </div>
  );
}

function TrafficTrend({ report, t, locale }: OverviewProps) {
  const days = new Map(report.inbound.days.map((row) => [row.day, row]));
  const rows = [...days.keys()].sort().map((day) => ({
    day,
    views: chartValue(days.get(day)?.denominator ?? null, null, false),
  }));
  const hasData = rows.some(({ views }) => views !== null);
  const color = chartColors[0];

  return (
    <section aria-label={t.trafficViewsTrend} className={`${analysisCardClassName} p-4 sm:p-5`}>
      <h3 className="mb-3 font-semibold">{t.trafficViewsTrend}</h3>
      {hasData ? (
        <ResponsiveContainer width="100%" height={220} minWidth={0} initialDimension={{ width: 400, height: 220 }}>
          <LineChart data={rows} accessibilityLayer margin={{ top: 12, bottom: 4, right: 12 }}>
            <CartesianGrid vertical={false} stroke="var(--color-stroke-subtle)" strokeDasharray="3 3" />
            <XAxis dataKey="day" axisLine={false} tickLine={false} tickMargin={8} minTickGap={28}
              tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(day: string) => day.slice(5).replace("-", "/")} />
            <YAxis domain={[0, "auto"]} allowDecimals={false} width={44} axisLine={false} tickLine={false}
              tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(value: number) => value.toLocaleString(locale, { notation: "compact" })} />
            <Tooltip filterNull={false} content={({ active, label }) => {
              if (!active || typeof label !== "string") return null;
              const day = days.get(label);
              const availability = day?.availability ?? "not_collected";

              return (
                <div className="rounded-lg border border-stroke-subtle bg-surface-raised p-3 text-xs tabular-nums shadow-lg">
                  <p className="mb-1 font-semibold">{label} (UTC)</p>
                  <p>{t.inboundTotal} · {metricValue(day?.denominator ?? null, locale)}</p>
                  {availability !== "measured" ? <p>{t[availability]}</p> : null}
                  {day?.quality.length ? <p className="text-text-muted">{t.quality} · {day.quality.join(", ")}</p> : null}
                  {day?.updatedAt ? <p className="text-text-muted">{t.updatedAt} · {day.updatedAt}</p> : null}
                </div>
              );
            }} />
            <Line dataKey="views" connectNulls={false}
              stroke={color} strokeWidth={2.5}
              dot={{ r: rows.length <= 45 ? 2.5 : 1.5, strokeWidth: 0, fill: color }}
              isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <p className="py-8 text-center text-sm text-text-muted">{t.not_collected}</p>
      )}
    </section>
  );
}
