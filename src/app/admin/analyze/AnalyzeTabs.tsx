"use client";
import { useSearchParams } from "next/navigation";
import { Tabs } from "radix-ui";
import { useAdmin } from "../AdminProvider";
import { AnalyzeDashboard } from "./AnalyzeDashboard";
import { AnalyzeTraffic } from "./AnalyzeTraffic";

export function AnalyzeTabs(props: {
  scope: string;
  version: number;
  initialCountry?: string | null;
}) {
  const {
    t: {
      analyze: { report: t },
    },
  } = useAdmin();
  const tab =
    useSearchParams().get("analyzeTab") === "traffic" ? "traffic" : "summary";
  return (
    <Tabs.Root
      value={tab}
      onValueChange={(value) => {
        const url = new URL(window.location.href);
        if (value === "traffic") url.searchParams.set("analyzeTab", value);
        else url.searchParams.delete("analyzeTab");
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      }}
    >
      <Tabs.List
        aria-label={t.title}
        className="mb-5 flex gap-2 border-b border-stroke-subtle"
      >
        {(["summary", "traffic"] as const).map((value) => (
          <Tabs.Trigger
            key={value}
            value={value}
            className="rounded-t-lg px-4 py-3 font-semibold focus-visible:outline-2 focus-visible:outline-brand-primary data-[state=active]:bg-brand-highlight/30 data-[state=active]:text-brand-primary"
          >
            {t[value]}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      <Tabs.Content value="summary">
        <AnalyzeDashboard {...props} />
      </Tabs.Content>
      <Tabs.Content value="traffic">
        <AnalyzeTraffic scope={props.scope} version={props.version} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
