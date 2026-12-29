"use client";

import { useI18n } from "@/i18n/I18nProvider";

import { Fragment } from "react";
import { type WikiBlock, type WikiTableCell } from "@kpool/wiki";

import { WikiGoogleTrends } from "../WikiGoogleTrends";
import { WikiEmbedFrame } from "../WikiEmbedFrame";
import { WikiRelatedProfiles } from "../WikiRelatedProfiles";
import { buildWikiPath } from "@kpool/wiki";
import { parseInlineMarkdown } from "../editing";
import { WikiBlockImage } from "../WikiBlockImage";

type WikiBlockDisplayProps = {
  googleTrendsSearchTerm?: string;
  block: WikiBlock;
  mountEmbeds?: boolean;
  language?: string;
  showEditableImageOverlay?: boolean;
  textClassName?: string;
  onSelectImage?: (imageIndex: number) => void;
  onImageMaxWidth?: (src: string, width: number) => void;
};

const textWrapClassName = "min-w-0 break-words [overflow-wrap:anywhere] [word-break:break-word]";
const inlineLinkClassName = `${textWrapClassName} text-sky-700 underline decoration-sky-500 underline-offset-2 transition hover:text-sky-800`;
const captionClassName = `${textWrapClassName} mt-2 text-base text-text-muted`;
const tableCellClassName = `${textWrapClassName} border-b border-stroke-subtle px-3 py-2`;

export function WikiBlockDisplay({
  googleTrendsSearchTerm = "",
  block,
  mountEmbeds = true,
  language = "ja",
  showEditableImageOverlay = false,
  onSelectImage,
  onImageMaxWidth,
  textClassName = "text-base leading-7 text-text-strong",
}: WikiBlockDisplayProps) {
  const { dictionary } = useI18n();
  const t = dictionary.wiki.ui;
  const renderPlainTextWithNamuLinks = (text: string, keyPrefix: string) => {
    const pattern = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
    const nodes: React.ReactNode[] = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null = pattern.exec(text);

    while (match) {
      const [raw, targetValue, displayValue] = match;
      const target = targetValue?.trim() ?? "";

      if (match.index > lastIndex) {
        nodes.push(text.slice(lastIndex, match.index));
      }

      if (target.startsWith("분류:") || target.startsWith("파일:")) {
        nodes.push(raw);
      } else {
        nodes.push(
          <a
            className={inlineLinkClassName}
            data-wiki-link-placement="body"
            href={buildWikiPath(language, target)}
            key={`${keyPrefix}-namu-link-${match.index}`}
            rel="noopener noreferrer"
            target="_blank"
          >
            {displayValue?.trim() || target}
          </a>,
        );
      }

      lastIndex = match.index + raw.length;
      match = pattern.exec(text);
    }

    if (lastIndex < text.length) {
      nodes.push(text.slice(lastIndex));
    }

    return nodes;
  };

  const renderInlineTokens = (content: string | ReturnType<typeof parseInlineMarkdown>) => {
    const tokens = typeof content === "string" ? parseInlineMarkdown(content) : content;

    return tokens.map((token, index) => {
      switch (token.kind) {
        case "strong":
          return <strong key={`strong-${index}`}>{renderInlineTokens(token.children)}</strong>;
        case "emphasis":
          return <em key={`em-${index}`}>{renderInlineTokens(token.children)}</em>;
        case "strikethrough":
          return <del key={`del-${index}`}>{renderInlineTokens(token.children)}</del>;
        case "link":
          const href = token.href.startsWith("/wiki/")
            ? buildWikiPath(
                language,
                decodeURIComponent(token.href.slice("/wiki/".length)),
              )
            : token.href;

          return (
            <a
              className={inlineLinkClassName}
              data-wiki-link-placement="body"
              href={href}
              key={`link-${index}`}
              rel="noopener noreferrer"
              target="_blank"
            >
              {renderInlineTokens(token.children)}
            </a>
          );
        case "footnote":
          return (
            <sup
              aria-label={`${t.footnote}: ${token.content}`}
              className="ml-1 text-sm font-semibold text-text-muted"
              key={`footnote-${index}`}
              title={token.content}
            >
              [*]
            </sup>
          );
        case "include":
          return (
            <span
              className={`${textWrapClassName} inline-flex max-w-full rounded-full border border-stroke-subtle px-2 py-0.5 text-sm font-semibold text-text-muted`}
              key={`include-${index}`}
            >
              {t.includedFrom} {token.target}
            </span>
          );
        case "escapedCharacter":
          return token.text;
        case "text":
          return (
            <Fragment key={`text-${index}`}>
              {token.text.split("\n").map((line, lineIndex) => (
                <Fragment key={`text-${index}-line-${lineIndex}`}>
                  {lineIndex > 0 ? <br /> : null}
                  {renderPlainTextWithNamuLinks(line, `text-${index}-line-${lineIndex}`)}
                </Fragment>
              ))}
            </Fragment>
          );
      }
    });
  };

  const renderTextBlock = (content: string) => (
    <p className={`${textWrapClassName} ${textClassName}`}>
      {renderInlineTokens(content)}
    </p>
  );

  switch (block.blockType) {
    case "text":
      return renderTextBlock(block.content);
    case "image":
      if (block.isHidden) {
        return null;
      }

      return (
        <figure>
          <WikiBlockImage alt={block.alt ?? ""} imageWidth={block.imageWidth} src={block.imageSrc} onMaxWidthChange={onImageMaxWidth} onSelect={onSelectImage ? () => onSelectImage(0) : undefined} showEditableOverlay={showEditableImageOverlay} />
          {block.caption ? <figcaption className={captionClassName}>{block.caption}</figcaption> : null}
        </figure>
      );
    case "image_gallery": {
      const visibleImages = block.images.map((image, index) => ({ ...image, index })).filter((image) => !image.isHidden);

      if (visibleImages.length === 0) {
        return null;
      }

      return (
        <figure>
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleImages.map((image) => (
              <WikiBlockImage key={`${image.imageIdentifier}-${image.index}`} alt={image.alt ?? ""} imageWidth={block.imageWidth} src={image.imageSrc} onMaxWidthChange={onImageMaxWidth} onSelect={onSelectImage ? () => onSelectImage(image.index) : undefined} showEditableOverlay={showEditableImageOverlay} />
            ))}
          </div>
          {block.caption ? <figcaption className={captionClassName}>{block.caption}</figcaption> : null}
        </figure>
      );
    }
    case "google_trends":
      return mountEmbeds ? <WikiGoogleTrends searchTerm={googleTrendsSearchTerm} language={language} /> : null;
    case "embed":
      return mountEmbeds ? <WikiEmbedFrame block={block} /> : null;
    case "quote":
      return (
        <blockquote className={`${textWrapClassName} border-l-4 border-text-muted/30 pl-4 text-lg leading-8 text-text-strong`}>
          {block.content}
          {block.source ? <cite className={`${textWrapClassName} mt-2 block text-base text-text-muted`}>{block.source}</cite> : null}
        </blockquote>
      );
    case "list":
      return block.listType === "numbered" ? (
        <ol className={`${textWrapClassName} list-decimal space-y-2 pl-6 text-base leading-7 text-text-strong`}>
          {block.items.map((item) => <li className={textWrapClassName} key={item}>{renderInlineTokens(item)}</li>)}
        </ol>
      ) : (
        <ul className={`${textWrapClassName} list-disc space-y-2 pl-6 text-base leading-7 text-text-strong`}>
          {block.items.map((item) => <li className={textWrapClassName} key={item}>{renderInlineTokens(item)}</li>)}
        </ul>
      );
    case "history": {
      const entriesByYear = new Map<number, typeof block.entries>();
      for (const entry of block.entries) {
        const entries = entriesByYear.get(entry.year);
        if (entries) entries.push(entry);
        else entriesByYear.set(entry.year, [entry]);
      }

      const yearGroups = [...entriesByYear].sort(([left], [right]) => right - left);

      return entriesByYear.size > 0 ? (
        <div className="min-w-0 space-y-3">
          {yearGroups.map(([year, entries]) => (
            <div key={year} role="group" aria-label={String(year)}>
              <div aria-hidden="true" className="flex items-center gap-2">
                <time className="rounded-lg bg-text-strong/5 px-2 py-1 text-sm font-semibold tabular-nums text-text-strong" dateTime={String(year)}>
                  {year}
                </time>
                <span className="h-px flex-1 bg-stroke-subtle" />
              </div>
              <ul className="divide-y divide-stroke-subtle">
                {entries.map(({ title, detail }, index) => (
                  <li className={`${textWrapClassName} px-2 py-3`} key={index}>
                    <p className={`${textClassName} font-semibold`}>{renderInlineTokens(title)}</p>
                    {detail ? <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-text-muted">{renderInlineTokens(detail)}</p> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null;
    }
    case "table":
      const headerCells: WikiTableCell[] | null =
        block.headerCells ?? block.headers?.map((header) => ({ content: header })) ?? null;
      const rowCells: WikiTableCell[][] =
        block.rowCells ?? block.rows.map((row) => row.map((cell) => ({ content: cell })));

      return (
        <div className="overflow-x-auto">
          <table
            className="min-w-full text-left text-base"
            style={block.tableWidth ? { width: `${block.tableWidth}px` } : undefined}
          >
            {headerCells ? (
              <thead>
                <tr>
                  {headerCells.map((header, index) => (
                    <th
                      className={tableCellClassName}
                      colSpan={header.colspan ?? 1}
                      key={`${header.content}-${index}`}
                    >
                      {header.content}
                    </th>
                  ))}
                </tr>
              </thead>
            ) : null}
            <tbody>
              {rowCells.map((row, rowIndex) => (
                <tr key={`row-${rowIndex}`}>
                  {row.map((cell, cellIndex) => (
                    <td
                      className={`${tableCellClassName} text-text-strong`}
                      colSpan={cell.colspan ?? 1}
                      key={`${cell.content}-${cellIndex}`}
                    >
                      {cell.content}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "profile_card_list":
      return <WikiRelatedProfiles block={block} language={language} />;
  }
}
