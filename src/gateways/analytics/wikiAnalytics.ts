import { getWikiResourceTypeFromSlug, isWikiResourceType, type WikiDetail } from "@kpool/wiki";
import { isSupportedLocale } from "@/i18n/locales";

export type AnalyticsWiki = Pick<WikiDetail,
  "wikiIdentifier" | "translationSetIdentifier" | "resourceType" | "language" | "slug"
> & { title: string };

export type WikiLinkPlacement = "basic_info" | "related_profile" | "body" | "other";
export type WikiLinkTarget = {
  href: string;
  placement: WikiLinkPlacement;
  wikiIdentifier?: string;
  resourceType?: string;
};

export type AnalyticsEvent = Record<string, string | number | null> & {
  event: "wiki_page_view" | "wiki_link_click" | "app_page_view" | "analytics_page_end" | "analytics_context";
};

export const resolveGtmContainerId = (enabled: string | undefined, id: string | undefined) =>
  enabled === "true" && id && /^GTM-[A-Z0-9]+$/.test(id) ? id : null;

const parseWikiPath = (path: string) => {
  const match = /^\/([^/]+)\/wiki\/([^/]+)\/?$/.exec(path)
    ?? /^\/wiki\/([^/]+)\/([^/]+)\/?$/.exec(path);
  if (!match) return null;
  try {
    const language = decodeURIComponent(match[1]);
    return isSupportedLocale(language) ? { language, slug: decodeURIComponent(match[2]) } : null;
  } catch {
    return null;
  }
};

const wikiFields = (wiki: AnalyticsWiki) => ({
  wiki_id: wiki.wikiIdentifier,
  wiki_translation_set_id: wiki.translationSetIdentifier,
  wiki_type: wiki.resourceType,
  wiki_language: wiki.language,
});

type BrowserContext = { location: string; referrer: string };

const emptyWikiFields = { wiki_id: null, wiki_translation_set_id: null, wiki_type: null, wiki_language: null };
const emptyLinkFields = { target_wiki_id: null, target_wiki_type: null, target_wiki_language: null, link_path: null, link_placement: null, link_type: null, link_host: null };

// Closed vocabularies, not a free-text campaign channel. Classification belongs to Analyze.
const allowedSources = new Set(["google", "yahoo", "bing", "x", "twitter", "instagram", "tiktok", "facebook", "youtube", "chatgpt", "gemini", "claude", "perplexity", "copilot"]);
const allowedMediums = new Set(["organic", "social", "referral", "ai", "cpc", "email"]);
const allowedCampaignValue = (url: URL, key: string, allowed: Set<string>) => {
  const values = url.searchParams.getAll(key);
  const value = values.length === 1 ? values[0].toLowerCase() : "";
  return allowed.has(value) ? value : null;
};
const normalizedHost = (url: URL) => url.hostname.toLowerCase().replace(/\.$/, "");

// URL queries, fragments and referrer credentials must never reach analytics.
const safeLocation = (value: string) => {
  if (!URL.canParse(value)) return "";
  const url = new URL(value);
  return url.protocol === "https:" || url.protocol === "http:" ? `${url.origin}${url.pathname}` : "";
};

// Each mounted application gets its own tracker; no cross-request or durable user state.
export const createWikiAnalytics = (
  readBrowser: () => BrowserContext,
  send: (event: AnalyticsEvent) => void,
  updateContext: (event: AnalyticsEvent) => void = () => {},
) => {
  let currentPath: string | null = null;
  let currentLocation = "";
  let referrer = "";
  let sourceFields = { referrer_wiki_id: null as string | null, referrer_host: null as string | null, entry_utm_source: null as string | null, entry_utm_medium: null as string | null };
  let viewed = false;
  let suspended = false;
  let context: AnalyticsEvent | null = null;

  const suspend = () => {
    if (!context || suspended) return;
    // Send while the Google tag still holds the OLD page context. GA4 owns the
    // engagement clock: an app timer would double-count its automatic duration.
    send({ ...context, event: "analytics_page_end" });
    suspended = true;
  };
  const setContext = (fields = emptyWikiFields as Record<string, string | null>, title = "k-pool") => {
    context = {
      event: "analytics_context", analytics_schema_version: 2,
      ...sourceFields,
      ...fields, ...emptyLinkFields,
      page_location: currentLocation, page_referrer: referrer, page_title: title,
    };
    updateContext(context);
  };
  const observeNavigation = (pathname: string) => {
    if (pathname === currentPath) return;
    const browser = readBrowser();
    suspend();
    const initial = currentPath === null;
    referrer = currentLocation || safeLocation(browser.referrer);
    const entrance = URL.canParse(browser.location) ? new URL(browser.location) : null;
    const source = URL.canParse(referrer) ? new URL(referrer) : null;
    const externalEntrance = initial && entrance && (!source || source.origin !== entrance.origin);
    sourceFields = {
      referrer_wiki_id: initial || typeof context?.wiki_id !== "string" ? null : context.wiki_id,
      referrer_host: source ? normalizedHost(source) : null,
      entry_utm_source: externalEntrance ? allowedCampaignValue(entrance, "utm_source", allowedSources) : null,
      entry_utm_medium: externalEntrance ? allowedCampaignValue(entrance, "utm_medium", allowedMediums) : null,
    };
    currentPath = pathname;
    currentLocation = safeLocation(browser.location);
    viewed = false;
    suspended = false;
    // Pending/failed public data has NO Wiki attribution. Only pageView can set it.
    setContext();
    if (!parseWikiPath(pathname)) {
      viewed = true;
      send({ ...context!, event: "app_page_view" });
    }
  };

  const matchesWiki = (pathname: string, wiki: AnalyticsWiki) => {
    const route = parseWikiPath(pathname);
    return route?.slug === wiki.slug && route.language === wiki.language;
  };

  return {
    observeNavigation,
    suspend,
    resume() { suspended = false; },
    pageView(pathname: string, wiki: AnalyticsWiki) {
      observeNavigation(pathname);
      if (viewed || !matchesWiki(pathname, wiki)) return;
      viewed = true;
      // Flush any pending un-attributed loading time before applying the Wiki.
      suspend();
      suspended = false;
      setContext(wikiFields(wiki), wiki.title);
      send({ ...context!, event: "wiki_page_view" });
    },
    linkClick(pathname: string, wiki: AnalyticsWiki, target: WikiLinkTarget) {
      observeNavigation(pathname);
      const location = readBrowser().location;
      if (!matchesWiki(pathname, wiki) || !URL.canParse(location) || !URL.canParse(target.href, location)) return;
      const url = new URL(target.href, location);
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      const current = new URL(location);
      const internal = url.origin === current.origin;
      if (internal && url.pathname === current.pathname && url.search === current.search && url.href.includes("#")) return;
      const route = internal ? parseWikiPath(url.pathname) : null;
      send({
        event: "wiki_link_click",
        analytics_schema_version: 2,
        ...sourceFields,
        ...wikiFields(wiki),
        page_location: currentLocation,
        page_referrer: referrer,
        page_title: wiki.title,
        target_wiki_id: route ? target.wikiIdentifier ?? null : null,
        target_wiki_type: route ? (target.resourceType && isWikiResourceType(target.resourceType)
          ? target.resourceType : getWikiResourceTypeFromSlug(route.slug)) : null,
        target_wiki_language: route?.language ?? null,
        link_type: route ? "wiki" : internal ? "internal" : "external",
        link_host: internal ? null : normalizedHost(url),
        link_path: url.pathname,
        link_placement: target.placement,
      });
    },
  };
};

const pushToDataLayer = (event: AnalyticsEvent) => {
  // A blocked/replaced tag must never interrupt navigation or rendering.
  try {
    const target = window as Window & { dataLayer?: unknown[] };
    target.dataLayer ??= [];
    target.dataLayer.push(event);
  } catch {
    // Analytics is best-effort and has no user-facing error state.
  }
};

export const createBrowserWikiAnalytics = () => createWikiAnalytics(
  () => ({ location: window.location.href, referrer: document.referrer }),
  pushToDataLayer,
  pushToDataLayer,
);
