"use client";
import { useSearchParams } from "next/navigation";
import { Tabs } from "radix-ui";
import { useAdmin } from "../AdminProvider";
import {
  AdminSectionTabBar,
  adminSectionTabClassName,
  adminSectionTabListClassName,
} from "../AdminSectionTabs";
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
  const requestedTab = useSearchParams().get("analyzeTab");
  const tab = requestedTab === "details" || requestedTab === "traffic" ? requestedTab : "summary";
  const reportTab = tab === "details" ? "details" : "summary";
  return (
    <Tabs.Root
      className="grid min-w-0 grid-cols-1 gap-5"
      value={tab}
      onValueChange={(value) => {
        const url = new URL(window.location.href);
        if (value === "summary") url.searchParams.delete("analyzeTab");
        else url.searchParams.set("analyzeTab", value);
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      }}
    >
      <AdminSectionTabBar>
        <Tabs.List aria-label={t.title} className={adminSectionTabListClassName}>
          {(["summary", "details", "traffic"] as const).map((value) => (
            <Tabs.Trigger
              key={value}
              value={value}
              className={`${adminSectionTabClassName(tab === value)} focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary`}
            >
              {t[value]}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </AdminSectionTabBar>
      {/* Keep the report, its filters and its active requests mounted when changing report tabs. */}
      <Tabs.Content value={reportTab}>
        <AnalyzeDashboard {...props} view={reportTab} />
      </Tabs.Content>
      <Tabs.Content value={reportTab === "summary" ? "details" : "summary"} />
      <Tabs.Content value="traffic">
        <AnalyzeTraffic scope={props.scope} version={props.version} />
      </Tabs.Content>
    </Tabs.Root>
  );
}
