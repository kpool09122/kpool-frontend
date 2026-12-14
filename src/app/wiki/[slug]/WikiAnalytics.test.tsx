import { StrictMode } from "react";
import Link from "next/link";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMockWikiDetail } from "@kpool/wiki";
import { AnalyticsProvider } from "@/components/Analytics/AnalyticsProvider";
import { PublicWikiAnalytics } from "@/components/Analytics/PublicWikiAnalytics";
import { WikiDetailPage } from "@/app/wiki/[slug]/WikiDetailPage";
import { WikiDetailContent } from "@/components/Wiki/WikiDetailContent";
import { I18nProvider } from "@/i18n/I18nProvider";

const navigation = vi.hoisted(() => ({ pathname: "/ja/wiki/gr-example", searchParams: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => navigation.pathname,
  useSearchParams: () => navigation.searchParams,
}));
vi.mock("next/script", () => ({ default: () => null }));
const wiki = { ...createMockWikiDetail("gr-example"), language: "ja" };
const events = () => (window as Window & { dataLayer?: Array<Record<string, unknown>> }).dataLayer ?? [];
const views = () => events().filter((event) => event.event === "wiki_page_view");

afterEach(() => {
  cleanup();
  delete (window as Window & { dataLayer?: unknown[] }).dataLayer;
  navigation.pathname = "/ja/wiki/gr-example";
  navigation.searchParams = new URLSearchParams();
});

describe("public Wiki measurement boundary", () => {
  it("flushes background and pagehide once and resumes on pageshow", () => {
    window.history.replaceState({}, "", navigation.pathname);
    const { unmount } = render(<AnalyticsProvider containerId="GTM-TEST"><PublicWikiAnalytics wiki={wiki}><span>Wiki</span></PublicWikiAnalytics></AnalyticsProvider>);
    const ends = () => events().filter((event) => event.event === "analytics_page_end" && event.wiki_id === wiki.wikiIdentifier);
    fireEvent(window, new Event("pagehide"));
    fireEvent(window, new Event("pagehide"));
    expect(ends()).toHaveLength(1);
    fireEvent(window, new Event("pageshow"));
    fireEvent(window, new Event("pagehide"));
    expect(ends()).toHaveLength(2);
    unmount();
    fireEvent(window, new Event("pageshow"));
    fireEvent(window, new Event("pagehide"));
    expect(ends()).toHaveLength(2);
  });
  it("tracks query-only navigation as the latest referrer without counting another Wiki view", () => {
    const navigate = (url: string) => {
      window.history.replaceState({}, "", url);
      navigation.pathname = window.location.pathname;
      navigation.searchParams = new URLSearchParams(window.location.search);
    };
    const ui = () => <StrictMode><AnalyticsProvider containerId="GTM-TEST">
      {navigation.pathname === "/ja/wiki/gr-example" ? <PublicWikiAnalytics wiki={wiki}><span>Wiki</span></PublicWikiAnalytics> : <span>Other page</span>}
    </AnalyticsProvider></StrictMode>;
    navigate("/ja?source=old");
    const { rerender } = render(ui());
    navigate("/ja?source=new");
    rerender(ui());
    navigate("/ja/wiki/gr-example");
    rerender(ui());
    expect(views()).toHaveLength(1);
    expect(views()[0]).toMatchObject({ event: "wiki_page_view", page_referrer: `${window.location.origin}/ja` });

    navigate("/ja/wiki/gr-example?tab=overview");
    rerender(ui());
    expect(views()).toHaveLength(1);
    navigate("/ja");
    rerender(ui());
    navigate("/ja/wiki/gr-example?tab=overview");
    rerender(ui());
    expect(views()).toHaveLength(2);
    expect(views()[1]).toMatchObject({ event: "wiki_page_view", page_referrer: `${window.location.origin}/ja` });
  });

  it("counts one successful view in StrictMode and measures keyboard/modified/middle clicks without changing navigation", () => {
    window.history.replaceState({}, "", navigation.pathname);
    const prevented: boolean[] = [];
    const ui = <StrictMode><AnalyticsProvider containerId="GTM-TEST">
      <PublicWikiAnalytics wiki={wiki}>
        <Link href="/ja/wiki/tl-member" data-wiki-link-placement="related_profile" data-wiki-id="member" onClick={(e) => { prevented.push(e.defaultPrevented); e.preventDefault(); }} onAuxClick={(e) => { prevented.push(e.defaultPrevented); e.preventDefault(); }}><span>Member</span></Link>
      </PublicWikiAnalytics>
    </AnalyticsProvider></StrictMode>;
    const { rerender } = render(ui);
    rerender(ui);
    expect(events().filter((event) => event.event === "wiki_page_view")).toHaveLength(1);
    fireEvent.click(screen.getByText("Member"), { detail: 0 });
    fireEvent.click(screen.getByText("Member"), { ctrlKey: true });
    fireEvent(screen.getByText("Member"), new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true }));
    fireEvent(screen.getByText("Member"), new MouseEvent("auxclick", { button: 2, bubbles: true, cancelable: true }));
    expect(events().filter((event) => event.event === "wiki_link_click")).toHaveLength(3);
    expect(prevented).toEqual([false, false, false, false]);
  });

  it("captures unannotated internal/external links once without preventing modified or middle clicks", () => {
    window.history.replaceState({}, "", navigation.pathname);
    const prevented: boolean[] = [];
    render(<AnalyticsProvider containerId="GTM-TEST"><PublicWikiAnalytics wiki={wiki}>
      <a href="https://EXAMPLE.COM/news?token=private#private" target="_blank" onClick={(e) => { prevented.push(e.defaultPrevented); e.preventDefault(); }} onAuxClick={(e) => { prevented.push(e.defaultPrevented); e.preventDefault(); }}><span>External</span></a>
      <Link href="/contact" onClick={(e) => e.preventDefault()}>Contact</Link>
      <a href="#section" onClick={(e) => e.preventDefault()}>Section</a>
    </PublicWikiAnalytics></AnalyticsProvider>);
    fireEvent.click(screen.getByText("External"), { ctrlKey: true });
    fireEvent(screen.getByText("External"), new MouseEvent("click", { button: 1, bubbles: true }));
    fireEvent(screen.getByText("External"), new MouseEvent("auxclick", { button: 1, bubbles: true, cancelable: true }));
    fireEvent.click(screen.getByText("Contact"));
    fireEvent.click(screen.getByText("Section"));
    const clicks = events().filter((event) => event.event === "wiki_link_click");
    expect(clicks).toHaveLength(3);
    expect(clicks[0]).toMatchObject({ link_type: "external", link_host: "example.com", link_path: "/news", link_placement: "other" });
    expect(clicks[2]).toMatchObject({ link_type: "internal", link_path: "/contact" });
    expect(prevented).toEqual([false, false, false]);
  });

  it("does not measure when disabled", () => {
    render(<AnalyticsProvider containerId={null}><PublicWikiAnalytics wiki={wiki}><span>Wiki</span></PublicWikiAnalytics></AnalyticsProvider>);
    expect(events()).toEqual([]);
  });

  it("shared preview content and failed public states do not generate views", () => {
    render(<AnalyticsProvider containerId="GTM-TEST"><I18nProvider initialLocale="ja">
      <WikiDetailContent data={wiki} language="ja" />
      <WikiDetailPage language="ja" slug={wiki.slug} wikiState={{ status: "empty" }} />
      <WikiDetailPage language="ja" slug={wiki.slug} wikiState={{ status: "loading" }} />
      <WikiDetailPage language="ja" slug={wiki.slug} wikiState={{ status: "error", message: "failure" }} />
    </I18nProvider></AnalyticsProvider>);
    expect(views()).toEqual([]);
    expect(events().at(-1)).toMatchObject({ event: "analytics_context", wiki_id: null });
  });
});
