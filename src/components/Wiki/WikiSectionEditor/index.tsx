"use client";

import { LocalizedForm } from "@/components/LocalizedForm";
import { useI18n } from "@/i18n/I18nProvider";

import { useEffect, useId, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import {
  isWikiBlock,
  isWikiSection,
  sortWikiSectionContents,
  type WikiBlock,
  type WikiBlockType,
  type WikiContentEditorId,
  type WikiContentMove,
  type WikiResourceType,
  type WikiSection,
} from "@kpool/wiki";

import { getString } from "../editing";
import { ChevronIcon, EditIcon, TrashIcon } from "../icons";
import { WikiAddContentControls } from "../WikiAddContentControls";
import { WikiBlockEditorItem } from "../WikiBlockEditorItem";
import { WikiFormActions } from "../WikiFormActions";
import { WikiReorderList, wikiReorderItemClassName, type WikiReorderItem } from "../WikiReorderList";
import { cardSurfaceStyle, sectionArticleClassName, sectionBodyClassName, sectionHeadingClassName } from "../styles";
import type { WikiImagePicker } from "../WikiImageLibrary/types";

type WikiSectionEditorProps = {
  googleTrendsSearchTerm?: string;
  ancestorsVisible?: boolean;
  disabled?: boolean;
  editingId: string | null;
  language: string;
  sourceWiki?: {
    language: string;
    resourceType: WikiResourceType;
    slug: string;
  };
  section: WikiSection;
  onEdit: (id: WikiContentEditorId) => void;
  onCancel: () => void;
  onSaveSection: (sectionKey: string, changes: Pick<WikiSection, "title">) => void;
  onSaveBlock: (blockKey: string, changes: Partial<WikiBlock>) => void;
  onAddSection: (parentSectionIdentifier: string) => void;
  onAddBlock: (sectionKey: string, blockType: WikiBlockType) => void;
  onDeleteContent: (identifier: string) => void;
  onMoveContent?: (move: WikiContentMove) => void;
  onRequestImage?: WikiImagePicker;
  reorder?: WikiReorderItem;
};

function WikiSectionForm({
  section,
  onCancel,
  onSave,
}: {
  section: WikiSection;
  onCancel: () => void;
  onSave: (changes: Pick<WikiSection, "title">) => void;
}) {
  const { dictionary } = useI18n();
  return (
    <LocalizedForm
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        onSave({
          title: getString(formData, "title"),
        });
      }}
    >
      <label className="grid gap-2 text-sm font-semibold text-text-strong">
        {dictionary.wiki.ui.sectionTitle}
        <input className="rounded-xl border border-stroke-subtle bg-surface-base px-3 py-2" defaultValue={section.title} name="title" />
      </label>
      <WikiFormActions onCancel={onCancel} />
    </LocalizedForm>
  );
}

export function WikiSectionEditor({
  googleTrendsSearchTerm = "",
  ancestorsVisible = true,
  disabled = false,
  editingId,
  language,
  section,
  sourceWiki,
  onEdit,
  onCancel,
  onSaveSection,
  onSaveBlock,
  onAddSection,
  onAddBlock,
  onDeleteContent,
  onMoveContent,
  onRequestImage,
  reorder,
}: WikiSectionEditorProps) {
  const { dictionary } = useI18n();
  const t = dictionary.wiki.ui;
  const contents = sortWikiSectionContents(section.contents);
  const hasSideHeading = section.depth === 1;
  const sectionEditorId: WikiContentEditorId = `section:${section.sectionKey}`;
  const [isOpen, setIsOpen] = useState(true);
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [previousAncestorsVisible, setPreviousAncestorsVisible] = useState(ancestorsVisible);
  const bodyId = useId();
  const actionsRef = useRef<HTMLDivElement>(null);
  const actionsButtonRef = useRef<HTMLButtonElement>(null);
  const actionsId = useId();
  const isVisible = ancestorsVisible && isOpen;

  if (previousAncestorsVisible !== ancestorsVisible) {
    setPreviousAncestorsVisible(ancestorsVisible);
    if (!ancestorsVisible) {
      // Restore the default opening without remounting the section body.
      setIsOpen(true);
      setIsActionsOpen(false);
    }
  }

  useEffect(() => {
    if (!isActionsOpen) return;
    const closeOnOutsidePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !actionsRef.current?.contains(event.target)) {
        setIsActionsOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointerDown, true);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointerDown, true);
  }, [isActionsOpen]);

  return (
    <article
      {...reorder?.attributes}
      className={`${sectionArticleClassName} relative [&:first-child>.wiki-section-reorder-handle]:top-0 ${wikiReorderItemClassName}${hasSideHeading ? " lg:grid lg:grid-cols-[160px_minmax(0,800px)] lg:gap-x-12" : ""}`}
      style={{ borderColor: "var(--wiki-card-border, var(--stroke-subtle))" }}
      data-testid={`wiki-edit-section-${section.sectionKey}`}
    >
      {reorder ? (
        <div className="wiki-section-reorder-handle absolute right-0 top-8 z-10">{reorder.handle}</div>
      ) : null}
      <div className={`flex items-center gap-1 text-left sm:gap-2${reorder ? " pr-11" : ""}${hasSideHeading ? " lg:flex-wrap lg:content-start lg:self-start lg:pr-0" : ""}`}>
        <h2 className={`${sectionHeadingClassName}${hasSideHeading ? " lg:mb-2 lg:basis-full" : ""}`}>
          {section.title}
        </h2>
        <button
          aria-controls={bodyId}
          aria-expanded={isOpen}
          aria-label={`${t.toggleSection}: ${section.title}`}
          className="shrink-0 rounded-lg p-2.5 text-text-muted transition hover:bg-text-strong/5 hover:text-text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-muted"
          onClick={() => setIsOpen((open) => !open)}
          type="button"
        >
          <span className="block transition-transform" style={{ transform: isOpen ? "rotate(180deg)" : undefined }}>
            <ChevronIcon />
          </span>
        </button>
        <button
          aria-label={`${t.editSection}: ${section.title}`}
          className="flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-text-muted transition hover:bg-text-strong/5 hover:text-text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-muted disabled:cursor-not-allowed disabled:opacity-40"
          disabled={disabled}
          onClick={() => {
            setIsOpen(true);
            onEdit(sectionEditorId);
          }}
          type="button"
        >
          <EditIcon />
          <span>{t.editSectionLabel}</span>
        </button>
        <div
          className="relative shrink-0"
          ref={actionsRef}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsActionsOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsActionsOpen(false);
              actionsButtonRef.current?.focus();
            }
          }}
        >
          <button
            aria-controls={actionsId}
            aria-expanded={isActionsOpen && !disabled}
            aria-label={`${t.sectionActions}: ${section.title}`}
            className="rounded-lg p-2.5 text-text-muted transition hover:bg-text-strong/5 hover:text-text-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-text-muted disabled:cursor-not-allowed disabled:opacity-40"
            disabled={disabled}
            onClick={() => setIsActionsOpen((open) => !open)}
            ref={actionsButtonRef}
            type="button"
          >
            <MoreHorizontal aria-hidden="true" size={18} />
          </button>
          {isActionsOpen && !disabled ? (
            <div className="absolute right-0 z-20 mt-2 min-w-48 rounded-xl border border-stroke-subtle p-1.5 shadow-soft" id={actionsId} style={cardSurfaceStyle}>
              <button
                aria-label={`${t.deleteSection}: ${section.title}`}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm text-status-danger transition hover:bg-status-danger/10 focus-visible:outline-2 focus-visible:outline-status-danger"
                onClick={() => {
                  setIsActionsOpen(false);
                  onDeleteContent(section.sectionKey);
                }}
                type="button"
              >
                <TrashIcon />
                {t.deleteSection}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <div
        className={`${sectionBodyClassName} min-w-0 space-y-6${hasSideHeading ? " lg:pt-0" : ""}`}
        hidden={!isOpen}
        id={bodyId}
      >
        {editingId === sectionEditorId ? (
          <WikiSectionForm
            onCancel={onCancel}
            onSave={(changes) => onSaveSection(section.sectionKey, changes)}
            section={section}
          />
        ) : null}

        <WikiReorderList
          items={contents}
          onMove={onMoveContent}
          parentSectionIdentifier={section.sectionKey}
          renderItem={(content, itemReorder) =>
            isWikiBlock(content) ? (
              <WikiBlockEditorItem
                googleTrendsSearchTerm={googleTrendsSearchTerm}
                block={content}
                disabled={disabled}
                isEditing={editingId === `block:${content.blockKey}`}
                key={content.blockKey}
                language={language}
                mountEmbeds={isVisible}
                onCancel={onCancel}
                onDelete={() => onDeleteContent(content.blockKey)}
                onEdit={() => onEdit(`block:${content.blockKey}`)}
                onSave={(changes) => onSaveBlock(content.blockKey, changes)}
                onRequestImage={onRequestImage}
                reorder={itemReorder}
                sourceWiki={sourceWiki}
              />
            ) : isWikiSection(content) ? (
              <WikiSectionEditor
                googleTrendsSearchTerm={googleTrendsSearchTerm}
                ancestorsVisible={isVisible}
                disabled={disabled}
                editingId={editingId}
                key={content.sectionKey}
                language={language}
                onAddBlock={onAddBlock}
                onAddSection={onAddSection}
                onCancel={onCancel}
                onDeleteContent={onDeleteContent}
                onEdit={onEdit}
                onMoveContent={onMoveContent}
                onSaveBlock={onSaveBlock}
                onSaveSection={onSaveSection}
                onRequestImage={onRequestImage}
                reorder={itemReorder}
                section={content}
                sourceWiki={sourceWiki}
              />
            ) : null}
        />

        <WikiAddContentControls
          disabled={disabled}
          onAddBlock={onAddBlock}
          onAddSection={onAddSection}
          section={section}
        />
      </div>
    </article>
  );
}
