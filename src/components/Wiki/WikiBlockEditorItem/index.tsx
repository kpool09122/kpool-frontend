"use client";

import { useI18n } from "@/i18n/I18nProvider";

import { type WikiBlock, type WikiResourceType } from "@kpool/wiki";

import { EditIcon, TrashIcon } from "../icons";
import { WikiBlockDisplay } from "../WikiBlockDisplay";
import { WikiGoogleTrends } from "../WikiGoogleTrends";
import { WikiBlockForm } from "../WikiBlockForm";
import { wikiReorderItemClassName, type WikiReorderItem } from "../WikiReorderList";
import { cardSurfaceMutedStyle, youtubeEmbedClassName } from "../styles";
import type { WikiImagePicker } from "../WikiImageLibrary/types";
import { toBlockImage } from "../WikiImageLibrary/wikiBlockImage";

type WikiBlockEditorItemProps = {
  googleTrendsSearchTerm?: string;
  block: WikiBlock;
  disabled?: boolean;
  isEditing: boolean;
  language: string;
  mountEmbeds?: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (changes: Partial<WikiBlock>) => void;
  onDelete: () => void;
  onRequestImage?: WikiImagePicker;
  reorder?: WikiReorderItem;
  sourceWiki?: {
    language: string;
    resourceType: WikiResourceType;
    slug: string;
  };
};

export function WikiBlockEditorItem({
  googleTrendsSearchTerm = "",
  block,
  disabled = false,
  isEditing,
  language,
  mountEmbeds = true,
  onEdit,
  onCancel,
  onSave,
  onDelete,
  onRequestImage,
  reorder,
  sourceWiki,
}: WikiBlockEditorItemProps) {
  const { dictionary } = useI18n();
  const t = dictionary.wiki.ui;
  const blockLabel = dictionary.wiki.blockTypes[block.blockType];
  const controls = (
    <div className="flex gap-2">
      {block.blockType !== "google_trends" ? <button aria-label={`${t.editBlock}: ${blockLabel}`} className="rounded-lg p-2 text-text-muted transition hover:bg-text-strong/5 hover:text-text-strong disabled:cursor-not-allowed disabled:opacity-40" disabled={disabled} onClick={onEdit} type="button"><EditIcon /></button> : null}
      <button aria-label={`${t.deleteBlock}: ${blockLabel}`} className="rounded-lg p-2 text-text-muted transition hover:bg-status-danger/10 hover:text-status-danger disabled:cursor-not-allowed disabled:opacity-40" disabled={disabled} onClick={onDelete} type="button"><TrashIcon /></button>
    </div>
  );

  if (isEditing && block.blockType !== "google_trends") {
    return (
      <article className="rounded-2xl border border-stroke-subtle p-4" data-testid={`wiki-edit-block-${block.blockKey}`} style={cardSurfaceMutedStyle}>
        <div className="mb-3 flex justify-end">
          {controls}
        </div>
        <WikiBlockForm block={block} onCancel={onCancel} onSave={onSave} onRequestImage={disabled ? undefined : onRequestImage} sourceWiki={sourceWiki} />
      </article>
    );
  }

  const contentWidthClassName = block.blockType === "embed" && block.provider === "youtube"
    ? youtubeEmbedClassName
    : "";

  return (
    <article
      {...reorder?.attributes}
      className={`group relative ${wikiReorderItemClassName} ${reorder ? "sm:pr-12" : contentWidthClassName}`}
      data-testid={`wiki-edit-block-${block.blockKey}`}
    >
      <div className="mb-2 flex items-center justify-end gap-1 sm:absolute sm:right-0 sm:top-0 sm:z-10 sm:mb-0">
        <div className="transition sm:rounded-lg sm:bg-surface-raised/95 sm:p-1 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
          {controls}
        </div>
        {reorder?.handle}
      </div>
      {block.blockType === "google_trends" ? (
        mountEmbeds && <WikiGoogleTrends searchTerm={googleTrendsSearchTerm} language={language} disabled={disabled} />
      ) : <WikiBlockDisplay
        googleTrendsSearchTerm={googleTrendsSearchTerm}
        block={block}
        language={language}
        mountEmbeds={mountEmbeds}
        showEditableImageOverlay
        onSelectImage={!disabled && onRequestImage ? (index) => {
          onRequestImage((image) => {
            const selected = toBlockImage(image);
            if (block.blockType === "image") onSave(selected);
            if (block.blockType === "image_gallery") onSave({ images: block.images.map((entry, entryIndex) => entryIndex === index ? selected : entry) });
          });
        } : undefined}
        textClassName="text-base leading-[30px] text-text-strong"
      />}
    </article>
  );
}
