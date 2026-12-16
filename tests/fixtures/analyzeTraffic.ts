import type {
  WikiTrafficReport,
  TrafficDirectionReport,
} from "../../src/gateways/analyze/analyzeReports";
export const trafficWikiId = "77777777-7777-4777-8777-777777777777";
export const otherWikiId = "88888888-8888-4888-8888-888888888888";
const categories = [
  "wiki",
  "internal_other",
  "search_google",
  "search_yahoo",
  "search_bing",
  "search_other",
  "social_x",
  "social_instagram",
  "social_tiktok",
  "social_other",
  "ai_chatgpt",
  "ai_gemini",
  "ai_claude",
  "ai_other",
  "external_other",
  "direct_unknown",
] as const;
const direction: TrafficDirectionReport = {
  denominator: "3",
  availability: "measured",
  quality: [],
  updatedAt: "2020-01-05T00:00:00.000000Z",
  categories: categories.map((category) => ({
    category,
    count: ["wiki", "search_google", "external_other"].includes(category)
      ? "1"
      : "0",
    percentage: ["wiki", "search_google", "external_other"].includes(category)
      ? "33.3"
      : "0.0",
    breakdown:
      category === "wiki"
        ? [
            {
              counterpart: otherWikiId,
              wiki: {
                wikiIdentifier: otherWikiId,
                displayName: "Other Wiki",
                language: "ko",
              },
              domain: null,
              count: "1",
              percentage: "33.3",
            },
          ]
        : category === "external_other"
          ? [
              {
                counterpart: "example.org",
                wiki: null,
                domain: "example.org",
                count: "1",
                percentage: "33.3",
              },
            ]
          : [],
  })),
  days: [
    {
      day: "2020-01-01",
      availability: "measured",
      denominator: "3",
      quality: [],
      updatedAt: "2020-01-05T00:00:00.000000Z",
      classificationVersion: "1",
      schemaVersion: "2",
    },
  ],
};
export const trafficReport: WikiTrafficReport = {
  from: "2020-01-01",
  to: "2020-01-01",
  wiki: { wikiIdentifier: trafficWikiId, displayName: "TWICE", language: "ja" },
  inbound: direction,
  outbound: {
    ...direction,
    denominator: "1",
    categories: categories.map((category) => ({
      category,
      count: category === "social_x" ? "1" : "0",
      percentage: category === "social_x" ? "100.0" : "0.0",
      breakdown: [],
    })),
    days: direction.days.map((day) => ({ ...day, denominator: "1" })),
  },
};
export function trafficWithState(
  availability: TrafficDirectionReport["availability"],
  zero = false,
): WikiTrafficReport {
  const transform = (
    report: TrafficDirectionReport,
  ): TrafficDirectionReport => ({
    ...report,
    availability,
    denominator:
      availability === "not_collected" ? null : zero ? "0" : report.denominator,
    quality:
      availability === "incomplete"
        ? ["sampled"]
        : availability === "not_collected"
          ? ["not_collected"]
          : [],
    updatedAt: availability === "not_collected" ? null : report.updatedAt,
    categories: report.categories.map((category) => ({
      ...category,
      count: zero || availability === "not_collected" ? "0" : category.count,
      percentage: null,
      breakdown: [],
    })),
    days: report.days.map((day) => ({
      ...day,
      availability,
      denominator:
        availability === "not_collected" ? null : zero ? "0" : day.denominator,
      quality: availability === "incomplete" ? ["sampled"] : [],
      updatedAt: availability === "not_collected" ? null : day.updatedAt,
    })),
  });
  return {
    ...trafficReport,
    inbound: transform(trafficReport.inbound),
    outbound: transform(trafficReport.outbound),
  };
}
