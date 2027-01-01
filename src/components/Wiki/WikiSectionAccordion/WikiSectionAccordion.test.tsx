import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { wikiStorySection, wikiStoryChildSection, wikiStoryEmbedBlock } from "../storybook/fixtures";
import { WikiSectionAccordion } from "./index";

vi.mock("../WikiEmbedFrame", () => ({
  WikiEmbedFrame: () => <div data-testid="embed" />,
}));
vi.mock("../WikiGoogleTrends", () => ({
  WikiGoogleTrends: () => <div data-testid="trends" />,
}));

const nestedSection = {
  ...wikiStorySection,
  contents: [{
    ...wikiStoryChildSection,
    contents: [wikiStoryEmbedBlock, {
      blockType: "google_trends" as const, blockKey: "trends", displayOrder: 20,
    }],
  }],
};

describe("WikiSectionAccordion", () => {
  afterEach(() => cleanup());

  it("renders the section summary closed by default", () => {
    render(<WikiSectionAccordion language="ja" section={wikiStorySection} />);

    const section = screen.getByTestId(`section-${wikiStorySection.sectionKey}`);

    expect(section).not.toHaveAttribute("open");
    expect(screen.getByText(wikiStorySection.title)).toBeInTheDocument();
    expect(
      screen.getByText(
        "The group balances brisk digital singles with a smaller number of concept-heavy mini albums.",
      ),
    ).toBeInTheDocument();
  });

  it.each([false, true])("gates nested embeds by all ancestors (default %s) and resets child opening", (openByDefault) => {
    render(<WikiSectionAccordion language="ja" section={nestedSection} openByDefault={openByDefault} />);
    const parentToggle = screen.getByTestId(`section-toggle-${nestedSection.sectionKey}`);
    const childToggle = () => screen.getByTestId(`section-toggle-${wikiStoryChildSection.sectionKey}`);
    const child = () => screen.getByTestId(`section-${wikiStoryChildSection.sectionKey}`);
    if (!openByDefault) {
      // Even an open child must not initialize beneath a closed ancestor.
      fireEvent.click(childToggle());
      expect(screen.queryByTestId("embed")).not.toBeInTheDocument();
      expect(screen.queryByTestId("trends")).not.toBeInTheDocument();
      fireEvent.click(parentToggle);
      expect(child()).not.toHaveAttribute("open");
      fireEvent.click(childToggle());
    }
    expect(screen.getByTestId("embed")).toBeInTheDocument();
    expect(screen.getByTestId("trends")).toBeInTheDocument();
    fireEvent.click(childToggle());
    expect(screen.queryByTestId("embed")).not.toBeInTheDocument();
    expect(screen.queryByTestId("trends")).not.toBeInTheDocument();
    fireEvent.click(childToggle());
    fireEvent.click(parentToggle);
    expect(screen.queryByTestId("embed")).not.toBeInTheDocument();
    expect(screen.queryByTestId("trends")).not.toBeInTheDocument();
    fireEvent.click(parentToggle);
    expect(child().hasAttribute("open")).toBe(openByDefault);
    expect(screen.queryByTestId("embed") !== null).toBe(openByDefault);
    expect(screen.queryByTestId("trends") !== null).toBe(openByDefault);
  });

  it("server renders normal blocks and nested canonical anchors while preserving hidden images", () => {
    const section = {
      ...wikiStorySection,
      contents: [
        ...wikiStorySection.contents,
        { ...wikiStoryChildSection, sectionKey: "linked-child", contents: [
          { blockType: "text" as const, blockKey: "linked-text", displayOrder: 1, content: "Nested [[gr-twice|TWICE]]" },
          { blockType: "history" as const, blockKey: "history", displayOrder: 2, entries: [{ year: 2026, title: "History [[gr-twice|TWICE]]", detail: "History detail" }] },
          { blockType: "image" as const, blockKey: "hidden", displayOrder: 3, imageSrc: "https://example.com/hidden.webp", imageIdentifier: "hidden", isHidden: true, alt: "Hidden image", caption: null },
        ] },
      ],
    };
    const document = new DOMParser().parseFromString(renderToStaticMarkup(
      <WikiSectionAccordion language="en" section={section} />,
    ), "text/html");
    expect(document.querySelector("details[open]")).toBeNull();
    const child = document.querySelector('[data-testid="section-linked-child"]');
    expect(child?.textContent).toContain("Nested TWICE");
    expect(child?.textContent).toContain("History detail");
    expect(child?.querySelectorAll('a[href="/en/wiki/gr-twice"]')).toHaveLength(2);
    expect(document.querySelector("blockquote")?.textContent).toContain("A dusk-to-dawn");
    expect(document.querySelector("table")?.textContent).toContain("Low Tide, High Lights");
    expect([...document.querySelectorAll("ul")].some((list) => list.textContent?.includes("Pearl Signal"))).toBe(true);
    expect(document.querySelectorAll("img").length).toBeGreaterThan(0);
    expect(document.querySelector('img[alt="Hidden image"]')).toBeNull();
    expect(document.querySelector('[data-testid="embed"]')).toBeNull();
  });

  it("renders the section body content after opening", () => {
    render(<WikiSectionAccordion language="ja" section={wikiStorySection} />);

    fireEvent.click(screen.getByTestId(`section-toggle-${wikiStorySection.sectionKey}`));

    expect(
      screen.getAllByText(
        "The group balances brisk digital singles with a smaller number of concept-heavy mini albums.",
      ).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Editable discography image").length).toBeGreaterThan(0);
  });

  it("renders section edit links without using the accordion toggle", () => {
    render(
      <WikiSectionAccordion
        editHref="/wiki/ja/gr-aurora-echo/edit"
        language="ja"
        section={wikiStorySection}
      />,
    );

    const section = screen.getByTestId(`section-${wikiStorySection.sectionKey}`);
    const editLink = screen.getByRole("link", {
      name: `セクションを編集: ${wikiStorySection.title}`,
    });

    expect(section).not.toHaveAttribute("open");
    expect(editLink).toHaveAttribute("href", "/wiki/ja/gr-aurora-echo/edit");
    editLink.addEventListener("click", (event) => event.preventDefault());
    fireEvent.click(editLink);
    expect(section).not.toHaveAttribute("open");
  });
});
