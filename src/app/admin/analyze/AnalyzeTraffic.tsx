"use client";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  getWikiTrafficReport,
  type TrafficDirectionReport,
} from "@/gateways/analyze/analyzeReports";
import { useAdmin } from "../AdminProvider";
import {
  defaultReportingPeriod,
  latestReportingDay,
  validReportingPeriod,
} from "./reportingPeriod";
import { AnalyzeWikiSelect } from "./AnalyzeWikiSelect";

type Labels = ReturnType<typeof useAdmin>["t"]["analyze"]["report"];

export function AnalyzeTraffic({
  scope,
  version,
}: {
  scope: string;
  version: number;
}) {
  const {
    locale,
    t: {
      analyze: { report: t },
    },
  } = useAdmin();
  const params = useSearchParams();
  const [defaults] = useState(defaultReportingPeriod);
  const from = params.get("from") ?? defaults.from;
  const to = params.get("to") ?? defaults.to;
  const wikiIdentifier = params.get("trafficWiki") ?? "";
  const wikiName = params.get("trafficWikiName") ?? "";
  const valid =
    validReportingPeriod(from, to) &&
    (!wikiIdentifier ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        wikiIdentifier,
      ));
  const [invalid, setInvalid] = useState(false);
  const query = new URLSearchParams({ from, to, wikiIdentifier }).toString();
  const report = useQuery({
    queryKey: ["admin", "analyze", "traffic", scope, version, locale, query],
    queryFn: ({ signal }) => getWikiTrafficReport(query, signal),
    enabled: valid && !!wikiIdentifier,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: "always",
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const nextFrom = String(data.get("from"));
    const nextTo = String(data.get("to"));
    if (!validReportingPeriod(nextFrom, nextTo)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    const url = new URL(window.location.href);
    url.searchParams.set("from", nextFrom);
    url.searchParams.set("to", nextTo);
    for (const [key, value] of [
      ["trafficWiki", data.get("target")],
      ["trafficWikiName", data.get("wikiName")],
    ]) {
      if (value) url.searchParams.set(String(key), String(value));
      else url.searchParams.delete(String(key));
    }
    const nextQuery = new URLSearchParams({
      from: nextFrom,
      to: nextTo,
      wikiIdentifier: String(data.get("target") ?? ""),
    }).toString();
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    if (valid && wikiIdentifier && query === nextQuery) void report.refetch();
  };
  const result = valid && wikiIdentifier ? report.data : undefined;
  const error =
    result?.status === "error"
      ? result.httpStatus
      : report.isError
        ? 502
        : null;
  const data = result?.status === "available" ? result.report : null;
  const inputClass =
    "mt-1 h-9 w-full min-w-0 rounded border border-stroke-subtle bg-surface-base px-2 text-sm";
  return (
    <section
      aria-label={t.traffic}
      className="min-w-0 space-y-4"
      aria-busy={report.isFetching}
    >
      <h2 className="text-xl font-semibold">{t.traffic}</h2>
      <form
        key={`${from}:${to}:${wikiIdentifier}:${wikiName}`}
        onSubmit={submit}
        className="grid min-w-0 grid-cols-2 items-end gap-3 xl:grid-cols-[9.5rem_9.5rem_minmax(12rem,1fr)_auto]"
      >
        <label className="text-xs">
          {t.from}
          <input
            name="from"
            type="date"
            required
            max={latestReportingDay()}
            defaultValue={from}
            className={inputClass}
          />
        </label>
        <label className="text-xs">
          {t.to}
          <input
            name="to"
            type="date"
            required
            max={latestReportingDay()}
            defaultValue={to}
            className={inputClass}
          />
        </label>
        <AnalyzeWikiSelect
          label={t.target}
          disabled={false}
          mode="wiki"
          initialSelection={
            wikiIdentifier
              ? {
                  translationSetIdentifier: "",
                  wikiIdentifier,
                  name: wikiName || t.selectedWiki,
                }
              : undefined
          }
        />
        <button
          type="submit"
          className="h-9 rounded-lg bg-brand-primary px-3 text-sm font-semibold text-white"
        >
          {t.apply}
        </button>
      </form>
      {!valid || invalid ? (
        <p role="alert">
          {t.invalidRequest} {t.invalid}
        </p>
      ) : null}
      {!wikiIdentifier ? <p role="status">{t.selectSingleWiki}</p> : null}
      {report.isFetching ? <p role="status">{t.loading}</p> : null}
      {error ? (
        <p role="alert">
          {error === 401
            ? t.unauthorized
            : error === 403
              ? t.forbidden
              : [400, 422].includes(error)
                ? t.invalidRequest
                : t.httpError}
        </p>
      ) : null}
      {data && !error ? (
        <>
          <p className="break-words font-semibold">
            {data.wiki.displayName ?? data.wiki.wikiIdentifier} (
            {data.wiki.language ?? t.unresolvedLanguage}) · {data.from} –{" "}
            {data.to} (UTC)
          </p>
          <p className="text-sm text-text-muted">{t.trafficRounding}</p>
          <div className="grid min-w-0 gap-4 xl:grid-cols-2">
            <TrafficDirection
              report={data.inbound}
              direction="inbound"
              t={t}
              locale={locale}
            />
            <TrafficDirection
              report={data.outbound}
              direction="outbound"
              t={t}
              locale={locale}
            />
          </div>
        </>
      ) : null}
    </section>
  );
}

function TrafficDirection({
  report,
  direction,
  t,
  locale,
}: {
  report: TrafficDirectionReport;
  direction: "inbound" | "outbound";
  t: Labels;
  locale: string;
}) {
  const count = (value: string | null) =>
    value === null
      ? "—"
      : /^\d+$/.test(value)
        ? BigInt(value).toLocaleString(locale)
        : value;
  const percentage = (value: string | null) =>
    value === null ? "—" : `${value}%`;
  return (
    <section
      aria-label={t[direction]}
      className="min-w-0 space-y-3 rounded-lg border border-stroke-subtle p-4"
    >
      <h3 className="text-lg font-semibold">{t[direction]}</h3>
      <p>
        {
          t[
            direction === "inbound"
              ? "inboundDenominator"
              : "outboundDenominator"
          ]
        }
        : <strong>{count(report.denominator)}</strong>
      </p>
      <p className="text-sm">{t.trafficDenominator}</p>
      {direction === "outbound" ? (
        <p className="text-sm">{t.clickWarning}</p>
      ) : null}
      <p role="status">
        {t[report.availability]}
        {report.availability === "measured" && report.denominator === "0"
          ? ` · ${t.noData}`
          : ""}
      </p>
      {report.availability === "incomplete" ? <p>{t.partialTraffic}</p> : null}
      <p className="break-words text-sm">
        {t.quality}: {report.quality.join(", ") || "—"}
      </p>
      <p className="break-words text-sm">
        {t.updatedAt}: {report.updatedAt ?? "—"}
      </p>
      <p className="text-right text-sm text-text-muted">{t.trafficValues}</p>
      <div className="space-y-2">
        {report.categories.map((category) => (
          <div
            key={category.category}
            className="min-w-0 rounded border border-stroke-subtle p-2"
          >
            <p className="flex flex-wrap justify-between gap-2">
              <span>{t.trafficCategories[category.category]}</span>
              <span>
                {count(category.count)} · {percentage(category.percentage)}
              </span>
            </p>
            {category.breakdown.length ? (
              <details className="mt-2">
                <summary className="cursor-pointer rounded focus-visible:outline-2">
                  {t.details}: {t.trafficCategories[category.category]}
                </summary>
                <p className="my-2 text-xs">{t.trafficDenominator}</p>
                <ul className="space-y-2 text-sm">
                  {category.breakdown.map((detail) => (
                    <li
                      key={detail.counterpart}
                      className="flex min-w-0 flex-wrap justify-between gap-2 border-t border-stroke-subtle pt-2"
                    >
                      <span className="min-w-0 break-all">
                        {detail.wiki
                          ? `${detail.wiki.displayName ?? detail.wiki.wikiIdentifier} (${detail.wiki.language ?? t.unresolvedLanguage})`
                          : (detail.domain ??
                            (detail.counterpart || t.unresolvedCounterpart))}
                      </span>
                      <span>
                        {count(detail.count)} · {percentage(detail.percentage)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ))}
      </div>
      <details>
        <summary className="cursor-pointer">
          {t.day} · {t.availability}
        </summary>
        <ul className="space-y-2 pt-2 text-sm">
          {report.days.map((day) => (
            <li key={day.day} className="break-words">
              {day.day}: {t[day.availability]} · {count(day.denominator)} ·{" "}
              {t.quality}: {day.quality.join(", ") || "—"} · {t.updatedAt}:{" "}
              {day.updatedAt ?? "—"}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
