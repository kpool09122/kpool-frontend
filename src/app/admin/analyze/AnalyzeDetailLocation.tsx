import { useMemo } from "react";
import type { AnalyzeReportDictionary } from "@/i18n/analyzeReports";
import type { Locale } from "@/i18n/locales";
import { countryCodes, getCountryLabel } from "@/utils/countryOptions";
import type { AnalyzeLocation } from "./analyzeConditions";
import coverage from "./regionalMapCoverage.json";
import { isSelectableRegion } from "./regionalSelection";
import { regionName } from "./regionPresentation";

const selectClassName =
  "mt-1 block h-9 w-full min-w-0 rounded border border-stroke-subtle bg-surface-base px-2 text-sm";

export function AnalyzeDetailLocation({ location, onChange, locale, t }: {
  location: AnalyzeLocation;
  onChange: (location: AnalyzeLocation) => void;
  locale: Locale;
  t: AnalyzeReportDictionary;
}) {
  const countries = useMemo(() =>
    countryCodes.map((code) => ({ code, label: getCountryLabel(code, locale) }))
      .sort((left, right) => left.label.localeCompare(right.label, locale)), [locale]);
  const { country, region, domestic } = location;
  const regions = useMemo(() => {
    if (!country) return [];
    return coverage.codes.filter((code) => code.startsWith(`${country}-`) && isSelectableRegion(country, code))
      .map((code) => ({ code, label: regionName(code, locale, t) }))
      .sort((left, right) => left.label.localeCompare(right.label, locale));
  }, [country, locale, t]);

  return (
    <div className="grid min-w-0 grid-cols-2 gap-3 sm:max-w-xl">
      <label className="min-w-0 text-xs">
        {t.country}
        <select
          className={selectClassName}
          value={country === null ? "unknown" : country ?? ""}
          onChange={(event) => {
            const value = event.currentTarget.value;
            onChange({ country: value === "unknown" ? null : value || undefined, domestic: false });
          }}
        >
          <option value="">{t.all}</option>
          <option value="unknown">{t.unknown}</option>
          {countries.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>
      {regions.length ? (
        <label className="min-w-0 text-xs">
          {t.region}
          <select
            className={selectClassName}
            value={domestic ? region === null ? "unknown" : region ?? "regional" : ""}
            onChange={(event) => {
              const value = event.currentTarget.value;
              onChange({
                country,
                region: value === "unknown" ? null : value === "regional" ? undefined : value || undefined,
                domestic: value !== "",
              });
            }}
          >
            <option value="">{t.countryTotal}</option>
            <option value="regional">{t.regions}</option>
            <option value="unknown">{t.unknownRegion}</option>
            {regions.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
          </select>
        </label>
      ) : null}
    </div>
  );
}
