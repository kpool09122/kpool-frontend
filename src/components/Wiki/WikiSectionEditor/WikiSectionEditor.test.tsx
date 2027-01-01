import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../i18n/I18nProvider";
import type { WikiContentEditorId } from "@kpool/wiki";

import { noop, wikiStoryChildSection, wikiStoryEmbedBlock, wikiStorySection } from "../storybook/fixtures";
import { WikiSectionEditor } from "./index";

vi.mock("../WikiEmbedFrame", () => ({
  WikiEmbedFrame: () => <div data-testid="embed" />,
}));
vi.mock("../WikiGoogleTrends", () => ({
  WikiGoogleTrends: () => <div data-testid="trends" />,
}));

const renderWithI18n = (ui: React.ReactElement) =>
  render(<I18nProvider initialLocale="en">{ui}</I18nProvider>);

describe("WikiSectionEditor", () => {
  afterEach(() => cleanup());

  it("keeps nested text and links mounted while hiding the body and unloading embeds", () => {
    const childSection = {
      ...wikiStoryChildSection,
      contents: [
        { blockType: "text" as const, blockKey: "linked-text", displayOrder: 1, content: "Nested [[gr-twice|TWICE]]" },
        wikiStoryEmbedBlock,
        { blockType: "google_trends" as const, blockKey: "trends", displayOrder: 20 },
      ],
    };
    renderWithI18n(
      <WikiSectionEditor
        editingId={null}
        language="en"
        onAddBlock={noop}
        onAddSection={noop}
        onCancel={noop}
        onDeleteContent={noop}
        onEdit={noop}
        onSaveBlock={noop}
        onSaveSection={noop}
        section={{ ...wikiStorySection, contents: [childSection] }}
      />,
    );

    const parentToggle = screen.getByRole("button", { name: `Toggle section: ${wikiStorySection.title}` });
    const childToggle = screen.getByRole("button", { name: `Toggle section: ${childSection.title}` });
    const link = screen.getByRole("link", { name: "TWICE" });
    expect(link).toHaveAttribute("href", "/en/wiki/gr-twice");
    expect(screen.getByTestId("embed")).toBeVisible();
    expect(screen.getByTestId("trends")).toBeVisible();

    fireEvent.click(childToggle);
    expect(link).not.toBeVisible();
    expect(screen.queryByTestId("embed")).not.toBeInTheDocument();
    expect(screen.queryByTestId("trends")).not.toBeInTheDocument();

    fireEvent.click(parentToggle);
    expect(link).toBeInTheDocument();
    expect(link).not.toBeVisible();
    expect(screen.queryByTestId("embed")).not.toBeInTheDocument();
    expect(screen.queryByTestId("trends")).not.toBeInTheDocument();

    fireEvent.click(parentToggle);
    expect(childToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "TWICE" })).toBe(link);
    expect(screen.getByTestId("embed")).toBeVisible();
    expect(screen.getByTestId("trends")).toBeVisible();
  });

  it("calls edit and delete handlers for the section header", () => {
    const onEdit = vi.fn();
    const onDeleteContent = vi.fn();

    renderWithI18n(
      <WikiSectionEditor
        editingId={null}
        language="ja"
        onAddBlock={() => {}}
        onAddSection={() => {}}
        onCancel={() => {}}
        onDeleteContent={onDeleteContent}
        onEdit={onEdit}
        onSaveBlock={() => {}}
        onSaveSection={() => {}}
        section={wikiStorySection}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: `Edit section: ${wikiStorySection.title}` }));
    expect(screen.queryByRole("button", { name: `Delete section: ${wikiStorySection.title}` })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: `Section actions: ${wikiStorySection.title}` }));
    fireEvent.click(screen.getByRole("button", { name: `Delete section: ${wikiStorySection.title}` }));

    expect(onEdit).toHaveBeenCalledWith(`section:${wikiStorySection.sectionKey}`);
    expect(onDeleteContent).toHaveBeenCalledWith(wikiStorySection.sectionKey);
  });

  it("dismisses section actions with Escape or an outside pointer", () => {
    renderWithI18n(
      <WikiSectionEditor
        editingId={null}
        language="ja"
        onAddBlock={() => {}}
        onAddSection={() => {}}
        onCancel={() => {}}
        onDeleteContent={() => {}}
        onEdit={() => {}}
        onSaveBlock={() => {}}
        onSaveSection={() => {}}
        section={wikiStorySection}
      />,
    );
    const actions = screen.getByRole("button", { name: `Section actions: ${wikiStorySection.title}` });
    fireEvent.click(actions);
    const deleteButton = screen.getByRole("button", { name: `Delete section: ${wikiStorySection.title}` });
    fireEvent.keyDown(deleteButton, { key: "Escape" });
    expect(actions).toHaveAttribute("aria-expanded", "false");
    expect(actions).toHaveFocus();

    fireEvent.click(actions);
    fireEvent.pointerDown(document.body);
    expect(actions).toHaveAttribute("aria-expanded", "false");
  });

  it("disables section edit, delete, and add controls", () => {
    const onEdit = vi.fn();
    const onDeleteContent = vi.fn();

    renderWithI18n(
      <WikiSectionEditor
        disabled
        editingId={null}
        language="ja"
        onAddBlock={() => {}}
        onAddSection={() => {}}
        onCancel={() => {}}
        onDeleteContent={onDeleteContent}
        onEdit={onEdit}
        onSaveBlock={() => {}}
        onSaveSection={() => {}}
        section={wikiStorySection}
      />,
    );

    const editButton = screen.getByRole("button", { name: `Edit section: ${wikiStorySection.title}` });
    const actionsButton = screen.getByRole("button", { name: `Section actions: ${wikiStorySection.title}` });

    expect(editButton).toBeDisabled();
    expect(actionsButton).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "+ Section" })[0]).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "+ Block" })[0]).toBeDisabled();

    fireEvent.click(editButton);
    fireEvent.click(actionsButton);
    expect(screen.queryByRole("button", { name: `Delete section: ${wikiStorySection.title}` })).not.toBeInTheDocument();

    expect(onEdit).not.toHaveBeenCalled();
    expect(onDeleteContent).not.toHaveBeenCalled();
  });

  it("renders the section title form when editing", () => {
    renderWithI18n(
      <WikiSectionEditor
        editingId={`section:${wikiStorySection.sectionKey}`}
        language="ja"
        onAddBlock={() => {}}
        onAddSection={() => {}}
        onCancel={() => {}}
        onDeleteContent={() => {}}
        onEdit={() => {}}
        onSaveBlock={() => {}}
        onSaveSection={() => {}}
        section={wikiStorySection}
      />,
    );

    expect(screen.getByLabelText("Section title")).toBeInTheDocument();
  });

  it("opens section editing without coupling it to the accordion toggle", () => {
    function TestSectionEditor() {
      const [editingId, setEditingId] = React.useState<WikiContentEditorId | null>(null);

      return (
        <WikiSectionEditor
          editingId={editingId}
          language="ja"
          onAddBlock={() => {}}
          onAddSection={() => {}}
          onCancel={() => setEditingId(null)}
          onDeleteContent={() => {}}
          onEdit={setEditingId}
          onSaveBlock={() => {}}
          onSaveSection={() => {}}
          section={wikiStorySection}
        />
      );
    }

    renderWithI18n(<TestSectionEditor />);

    const section = screen
      .getByTestId(`wiki-edit-section-${wikiStorySection.sectionKey}`);
    const toggle = screen.getByRole("button", {
      name: `Toggle section: ${wikiStorySection.title}`,
    });

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(section).not.toHaveTextContent("Section title");

    fireEvent.click(screen.getByRole("button", { name: `Edit section: ${wikiStorySection.title}` }));

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByLabelText("Section title")).toBeInTheDocument();
  });
});
