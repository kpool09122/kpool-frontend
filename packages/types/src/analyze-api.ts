import { makeApi, Zodios, type ZodiosOptions } from "@zodios/core";
import { z } from "zod";

const MetricDefinition = z
  .object({
    source: z.string(),
    metric: z.string(),
    grain: z.string(),
    version: z.string(),
  })
  .passthrough();
const MetricDay = z
  .object({
    day: z.string(),
    availability: z.enum([
      "measured",
      "not_collected",
      "missing",
      "incomplete",
    ]),
    value: z.string().nullable(),
    denominator: z.number().int().nullable(),
    quality: z.array(z.string()),
    updatedAt: z.string().nullable(),
    actorCount: z.string().nullish(),
  })
  .passthrough();
const CountryMetric = z
  .object({
    country: z.string().nullable(),
    value: z.string().nullable(),
    denominator: z.number().int().nullable(),
    quality: z.array(z.string()),
    actorCount: z.string().nullish(),
  })
  .passthrough();
const PeriodComparison = z
  .object({
    from: z.string(),
    to: z.string(),
    percentageChange: z.string().nullable(),
    reason: z
      .enum([
        "no_previous_data",
        "no_current_data",
        "zero_baseline",
        "invalid_denominator",
        "not_applicable",
      ])
      .nullable(),
    actorPercentageChange: z.string().nullable(),
    actorReason: z
      .enum([
        "no_previous_data",
        "no_current_data",
        "zero_baseline",
        "invalid_denominator",
        "not_applicable",
      ])
      .nullable(),
  })
  .passthrough();
const MetricReport = z
  .object({
    definition: MetricDefinition,
    revision: z.string().nullable(),
    days: z.array(MetricDay),
    total: z.string().nullable(),
    denominator: z.number().int().nullable(),
    actorCount: z.string().nullable(),
    countries: z.array(CountryMetric),
    comparison: PeriodComparison.nullable(),
  })
  .passthrough();
const AppDailySummaryReport = z
  .object({ applicationUsers: MetricReport, registeredUsers: MetricReport })
  .passthrough();
const KPool_Common_ProblemDetails = z
  .object({
    type: z.string(),
    status: z.number().int(),
    title: z.string(),
    detail: z.string(),
    instance: z.string(),
    code: z.string(),
  })
  .partial()
  .passthrough();
const RegionMetric = z
  .object({
    region: z.string().nullable(),
    mapSupported: z.boolean(),
    value: z.string().nullable(),
    denominator: z.number().int().nullable(),
    quality: z.array(z.string()),
    actorCount: z.string().nullish(),
  })
  .passthrough();
const RegionalMetricReport = z
  .object({
    definition: MetricDefinition,
    revision: z.string().nullable(),
    days: z.array(MetricDay),
    total: z.string().nullable(),
    denominator: z.number().int().nullable(),
    actorCount: z.string().nullable(),
    regions: z.array(RegionMetric),
    comparison: PeriodComparison.nullable(),
  })
  .passthrough();
const AppRegionalDailySummaryReport = z
  .object({
    applicationUsers: RegionalMetricReport,
    registeredUsers: RegionalMetricReport,
  })
  .passthrough();
const KPool_Common_Uuid = z.string();
const PolicyStatement = z
  .object({
    effect: z.enum(["allow", "deny"]),
    actions: z.array(z.literal("analysis:view")),
    resourceTypes: z.array(z.literal("analysis")),
  })
  .passthrough();
const PolicySummary = z
  .object({
    policyIdentifier: KPool_Common_Uuid.uuid(),
    name: z.string(),
    statements: z.array(PolicyStatement),
  })
  .passthrough();
const PrincipalSnapshot = z
  .object({
    principalIdentifier: KPool_Common_Uuid.uuid(),
    identityIdentifier: KPool_Common_Uuid.uuid(),
    status: z.enum(["active", "suspended", "forced_stop"]),
    policies: z.array(PolicySummary),
  })
  .passthrough();
const PrincipalSummary = z
  .object({
    principalIdentifier: KPool_Common_Uuid.uuid(),
    identityIdentifier: KPool_Common_Uuid.uuid(),
  })
  .passthrough();
const wikiIdentifier = KPool_Common_Uuid.nullish();
const WikiDailySummaryReport = z
  .object({
    views: MetricReport,
    viewers: MetricReport,
    engagementTime: MetricReport,
    submissions: MetricReport,
    publications: MetricReport,
  })
  .passthrough();
const WikiRegionalDailySummaryReport = z
  .object({
    views: RegionalMetricReport,
    viewers: RegionalMetricReport,
    engagementTime: RegionalMetricReport,
    submissions: RegionalMetricReport,
    publications: RegionalMetricReport,
  })
  .passthrough();
const TrafficWiki = z
  .object({
    wikiIdentifier: KPool_Common_Uuid.uuid(),
    displayName: z.string().nullable(),
    language: z.string().nullable(),
  })
  .passthrough();
const TrafficDetail = z
  .object({
    counterpart: z.string(),
    wiki: TrafficWiki.nullable(),
    domain: z.string().nullable(),
    count: z.string(),
    percentage: z.string().nullable(),
  })
  .passthrough();
const TrafficCategoryReport = z
  .object({
    category: z.enum([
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
    ]),
    count: z.string(),
    percentage: z.string().nullable(),
    breakdown: z.array(TrafficDetail),
  })
  .passthrough();
const TrafficDay = z
  .object({
    day: z.string(),
    availability: z.enum(["measured", "not_collected", "incomplete"]),
    denominator: z.string().nullable(),
    quality: z.array(z.string()),
    updatedAt: z.string().nullable(),
    classificationVersion: z.string().nullable(),
    schemaVersion: z.string().nullable(),
  })
  .passthrough();
const TrafficDirectionReport = z
  .object({
    denominator: z.string().nullable(),
    availability: z.enum(["measured", "not_collected", "incomplete"]),
    quality: z.array(z.string()),
    updatedAt: z.string().nullable(),
    categories: z.array(TrafficCategoryReport),
    days: z.array(TrafficDay),
  })
  .passthrough();
const WikiTrafficReport = z
  .object({
    from: z.string(),
    to: z.string(),
    wiki: TrafficWiki,
    inbound: TrafficDirectionReport,
    outbound: TrafficDirectionReport,
  })
  .passthrough();
const KPool_Common_PrincipalStatusConflictProblem = KPool_Common_ProblemDetails;

export const schemas = {
  MetricDefinition,
  MetricDay,
  CountryMetric,
  PeriodComparison,
  MetricReport,
  AppDailySummaryReport,
  KPool_Common_ProblemDetails,
  RegionMetric,
  RegionalMetricReport,
  AppRegionalDailySummaryReport,
  KPool_Common_Uuid,
  PolicyStatement,
  PolicySummary,
  PrincipalSnapshot,
  PrincipalSummary,
  wikiIdentifier,
  WikiDailySummaryReport,
  WikiRegionalDailySummaryReport,
  TrafficWiki,
  TrafficDetail,
  TrafficCategoryReport,
  TrafficDay,
  TrafficDirectionReport,
  WikiTrafficReport,
  KPool_Common_PrincipalStatusConflictProblem,
};

const endpoints = makeApi([
  {
    method: "get",
    path: "/app/daily-summary",
    alias: "AnalysisOperations_getAppDailySummaryReport",
    description: `Get all App metrics for an inclusive UTC period of at most six calendar months ending no later than UTC D-3. Stored historical periods have no age cutoff. Requires active Account/Account principal and enrolled active Analyze principal with analysis:view. General grants all analyses; explicit Deny wins. Authorization is re-evaluated on every request. country&#x3D;unknown selects unknown; omitted/null selects all. Country breakdowns are unavailable for imports predating country collection. Never returns individual viewer/actor identifiers. Invalid period: 400; invalid query format: 422.`,
    requestFormat: "json",
    parameters: [
      {
        name: "from",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "to",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "country",
        type: "Query",
        schema: z.string().nullish(),
      },
    ],
    response: AppDailySummaryReport,
    errors: [
      {
        status: 400,
        description: `The server could not understand the request due to invalid syntax.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "get",
    path: "/app/regional-daily-summary",
    alias: "RegionalAnalysisOperations_getAppRegionalDailySummaryReport",
    description: `Country required (ISO 3166-1 alpha-2). region omitted/null returns the country trend and exact-region breakdown; region&#x3D;unknown selects unknown, otherwise a complete country-prefixed known subdivision code, e.g. JP-13 or DE-BE (valid even though DE is not in map coverage). Mismatched/invalid codes and missing country return 422. Same inclusive UTC period (at most six calendar months, ending no later than D-3; invalid period 400) and fresh analysis:view authorization as the country endpoint. Registered users are final-day closing balances attributed to immutable verified registration-time region, including archives, never account addresses. Old API remains unchanged. No raw viewer/actor identifiers are returned.`,
    requestFormat: "json",
    parameters: [
      {
        name: "from",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "to",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "country",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "region",
        type: "Query",
        schema: z.string().nullish(),
      },
    ],
    response: AppRegionalDailySummaryReport,
    errors: [
      {
        status: 400,
        description: `The server could not understand the request due to invalid syntax.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "get",
    path: "/principal/me",
    alias: "PrincipalOperations_getCurrentPrincipal",
    description: `Inspect the authenticated identity&#x27;s Analyze principal in the current account, including suspended/forced-stop states. Returns 404 before Analyze enrollment. Returns the principal status and effective policies.`,
    requestFormat: "json",
    response: PrincipalSnapshot,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 404,
        description: `The server cannot find the requested resource.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "post",
    path: "/principals",
    alias: "PrincipalOperations_createPrincipal",
    description: `Enable Analyze for the authenticated identity and current account. No caller-supplied identity or account is accepted. Requires active direct account membership, joins the account&#x27;s General group. General&#x27;s default role allows viewing every analysis, including other owners&#x27; Wikis and ALL, but suspended/forced-stop principals, missing grants and explicit Deny are rejected. Duplicate enrollment returns 409 without restoring permissions. Authorization cleanup never deletes analysis data.`,
    requestFormat: "json",
    response: PrincipalSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 409,
        description: `The request conflicts with the current state of the server.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "get",
    path: "/wiki/daily-summary",
    alias: "AnalysisOperations_getWikiDailySummaryReport",
    description: `Get all Wiki metrics under the App period/authorization rules, including other owners&#x27; Wikis. Omit both target identifiers for ALL; specify either Wiki or translation set, never both. language/country filter all Wiki metrics. country&#x3D;unknown selects unknown; omitted/null selects all. Stored zero values are measured zero; no summary rows means not_collected, including complete empty imports. Import failures leave published measurements unchanged and are handled through error monitoring and period-specific command retries. Operations read histories independently of imports. Counts, time and viewer-days sum; actor counts are period-distinct Principals. Country unknown is null. Countries without summary/history rows are omitted; absence alone does not prove measured zero. Authorization is re-evaluated on every request.`,
    requestFormat: "json",
    parameters: [
      {
        name: "from",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "to",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "wikiIdentifier",
        type: "Query",
        schema: wikiIdentifier,
      },
      {
        name: "translationSetIdentifier",
        type: "Query",
        schema: wikiIdentifier,
      },
      {
        name: "language",
        type: "Query",
        schema: z.enum(["ja", "ko", "en"]).nullish(),
      },
      {
        name: "country",
        type: "Query",
        schema: z.string().nullish(),
      },
    ],
    response: WikiDailySummaryReport,
    errors: [
      {
        status: 400,
        description: `The server could not understand the request due to invalid syntax.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "get",
    path: "/wiki/regional-daily-summary",
    alias: "RegionalAnalysisOperations_getWikiRegionalDailySummaryReport",
    description: `Same country/region/period/authorization contract as the App regional endpoint. Wiki and translation set are mutually exclusive; omit both for ALL. language, target and region apply to every Wiki metric. Views/viewers are additive daily measurements, not globally deduplicated users. Engagement is the summed numerator and denominator (derive weighted average, never average regional averages). Operation actors are distinct Principals across the full selected period; never sum daily/region actor counts. Direct-history measured zero is distinct from missing/uncollected GA4 rows; missing history attribution is incomplete. Existing country endpoint never reads regional projections.`,
    requestFormat: "json",
    parameters: [
      {
        name: "from",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "to",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "country",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "region",
        type: "Query",
        schema: z.string().nullish(),
      },
      {
        name: "wikiIdentifier",
        type: "Query",
        schema: wikiIdentifier,
      },
      {
        name: "translationSetIdentifier",
        type: "Query",
        schema: wikiIdentifier,
      },
      {
        name: "language",
        type: "Query",
        schema: z.enum(["ja", "ko", "en"]).nullish(),
      },
    ],
    response: WikiRegionalDailySummaryReport,
    errors: [
      {
        status: 400,
        description: `The server could not understand the request due to invalid syntax.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "get",
    path: "/wiki/traffic",
    alias: "AnalysisOperations_getWikiTrafficReport",
    description: `Wiki traffic for exactly one required language-specific Wiki UUID, under the existing analysis:view authorization rules including other owners&#x27; Wikis. Language follows that Wiki; no independent language/translation-set filter. Inclusive UTC dates, at most six calendar months, ending at UTC D-3 or earlier. Missing/deleted public Wiki labels are null without discarding stored traffic. Invalid period: 400; missing/malformed query: 422; unauthenticated: 401; missing grant, Deny or inactive Account/principals: 403. Server errors use existing ProblemDetails. Authorization is rechecked on each direct Query/HTTP call.`,
    requestFormat: "json",
    parameters: [
      {
        name: "from",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "to",
        type: "Query",
        schema: z.string(),
      },
      {
        name: "wikiIdentifier",
        type: "Query",
        schema: z.string().uuid(),
      },
    ],
    response: WikiTrafficReport,
    errors: [
      {
        status: 400,
        description: `The server could not understand the request due to invalid syntax.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
]);

export const analyzeApi = new Zodios(endpoints);

export function createApiClient(baseUrl: string, options?: ZodiosOptions) {
  return new Zodios(baseUrl, endpoints, options);
}
