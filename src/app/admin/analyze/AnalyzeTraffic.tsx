"use client";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { getWikiTrafficReport } from "@/gateways/analyze/analyzeReports";
import { useAdmin } from "../AdminProvider";
import {
  defaultReportingPeriod,
  latestReportingDay,
  validReportingPeriod,
} from "./reportingPeriod";
import { AnalyzeWikiSelect } from "./AnalyzeWikiSelect";
import { TrafficOverview } from "./TrafficOverview";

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
      {data && !error ? <TrafficOverview report={data} t={t} locale={locale} /> : null}
    </section>
  );
}
