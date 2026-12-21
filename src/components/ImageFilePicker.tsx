import { ImageIcon, TrashIcon, UploadIcon } from "@radix-ui/react-icons";
import { useId, useRef, useState } from "react";

type ImageFilePickerProps = {
  accept: string;
  disabled: boolean;
  heading: string;
  guidance: string;
  preview: string | null;
  previewAlt: string;
  inputLabel?: string;
  inputTestId?: string;
  resourceType?: string;
  t: { chooseOrDrop: string; removeSelectedFile: string };
  onSelect: (files: FileList | null) => void;
  onClear: () => void;
};

export function ImageFilePicker({
  accept, disabled, heading, guidance, preview, previewAlt, inputLabel,
  inputTestId, resourceType, t, onSelect, onClear,
}: ImageFilePickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const guidanceId = useId();

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <ImageIcon aria-hidden="true" className="size-4 text-text-muted" />
          {heading}
        </h3>
        {preview && (
          <button
            aria-label={t.removeSelectedFile}
            className="inline-flex size-11 items-center justify-center rounded-lg text-text-muted transition hover:bg-status-danger/10 hover:text-status-danger focus-visible:outline-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:opacity-40"
            disabled={disabled}
            onClick={onClear}
            title={t.removeSelectedFile}
            type="button"
          >
            <TrashIcon aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {preview ? (
        <figure className="overflow-hidden rounded-xl border border-stroke-subtle bg-surface-base">
          {/* Local previews are data URLs from the cropper. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img alt={previewAlt} className="block max-h-[40dvh] w-full object-contain" src={preview} />
        </figure>
      ) : (
        <>
          <button
            className={`flex min-h-40 w-full flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
              dragging && !disabled
                ? "border-brand-primary bg-brand-highlight/30"
                : "border-stroke-subtle bg-surface-base hover:bg-brand-highlight/20"
            } disabled:cursor-not-allowed disabled:opacity-60`}
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            onDragOver={event => {
              event.preventDefault();
              if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={event => {
              event.preventDefault();
              setDragging(false);
              if (!disabled) onSelect(event.dataTransfer.files);
            }}
            type="button"
          >
            <UploadIcon aria-hidden="true" className="size-6 text-brand-primary" />
            <span className="mt-2 text-sm font-semibold">{t.chooseOrDrop}</span>
            <span id={guidanceId} className="mt-1 text-xs text-text-muted">{guidance}</span>
          </button>
          <input
            ref={inputRef}
            accept={accept}
            aria-label={inputLabel ?? t.chooseOrDrop}
            aria-describedby={guidanceId}
            className="sr-only"
            data-resource-type={resourceType}
            data-testid={inputTestId}
            disabled={disabled}
            onChange={event => {
              onSelect(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
            tabIndex={-1}
            type="file"
          />
        </>
      )}
    </div>
  );
}
