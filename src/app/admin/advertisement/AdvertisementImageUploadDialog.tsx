"use client";

import { ArrowRightIcon } from "@radix-ui/react-icons";
import { Dialog } from "radix-ui";
import { useScopedMutation } from "../useScopedMutation";
import { useState } from "react";
import { ImageCropper, readFileAsDataUrl } from "@/components/ImageCropper";
import { ImageFilePicker } from "@/components/ImageFilePicker";
import {
  advertisementCropPayload,
  advertisementImageAccept,
  uploadAdvertisementImage,
  validateAdvertisementFile,
} from "@/gateways/advertisement/advertisementImages";
import type { I18nDictionary } from "@/i18n/dictionaries";

type ImageText = I18nDictionary["admin"]["advertisement"]["images"];
type Selection =
  | { stage: "reading" }
  | { stage: "cropping"; source: string }
  | { stage: "ready"; preview: string; base64: string };

export function AdvertisementImageUploadDialog({ t, onClose, onUploaded }: { t: ImageText; onClose: () => void; onUploaded: () => void }) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const upload = useScopedMutation(async (signal, base64: string) => {
    const result = await uploadAdvertisementImage(base64, { signal });
    if (result.ok && !signal.aborted) onUploaded();
    if (!result.ok) return result.status;
  });
  const busy = upload.isPending;
  const status = upload.data;
  const error = selectionError ?? (
    status === 401 || status === 403 ? t.forbidden :
    status === 422 ? t.invalidImage :
    status !== undefined || upload.isError ? t.uploadFailed : null
  );

  const clear = () => {
    upload.reset();
    setSelection(null);
    setSelectionError(null);
  };

  const select = (files: FileList | null) => {
    if (!files?.length || selection || upload.isRunning()) return;
    const file = files[0];
    if (files.length !== 1 || !validateAdvertisementFile(file)) {
      setSelectionError(t.invalid);
      return;
    }
    setSelectionError(null);
    setSelection({ stage: "reading" });
    readFileAsDataUrl(file).then(source => {
      setSelection({ stage: "cropping", source });
    }).catch(() => {
      setSelection(null);
      setSelectionError(t.readFailed);
    });
  };

  const confirmCrop = (preview: string) => {
    const payload = advertisementCropPayload(preview);
    if (payload.error) {
      setSelectionError(t[payload.error]);
      return;
    }
    setSelectionError(null);
    setSelection({ stage: "ready", preview, base64: payload.base64 });
  };

  const send = () => {
    if (selection?.stage === "ready") upload.run(selection.base64);
  };

  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !upload.isRunning()) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[1.5rem] border border-stroke-subtle bg-surface-raised text-text-strong shadow-soft"
          onEscapeKeyDown={event => { if (upload.isRunning()) event.preventDefault(); }}
          onPointerDownOutside={event => { if (upload.isRunning()) event.preventDefault(); }}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-stroke-subtle px-4 py-3 sm:px-6 sm:py-4">
            <Dialog.Title className="text-xl font-semibold">{t.title}</Dialog.Title>
            <Dialog.Description className="sr-only">{t.guidance}</Dialog.Description>
            <Dialog.Close disabled={busy} className="shrink-0 rounded-full border border-stroke-subtle px-4 py-2 text-sm font-semibold transition hover:bg-brand-highlight/30 disabled:opacity-60">
              {t.close}
            </Dialog.Close>
          </div>
          <form className="grid min-h-0 gap-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6" onSubmit={event => { event.preventDefault(); send(); }}>
            {selection?.stage === "cropping" ? (
              <ImageCropper
                size="compact"
                sourceDataUrl={selection.source}
                t={t.cropper}
                onCancel={clear}
                onConfirm={confirmCrop}
                onError={setSelectionError}
              />
            ) : selection?.stage === "reading" ? (
              <p role="status">{t.cropper.loading}</p>
            ) : (
              <ImageFilePicker
                accept={advertisementImageAccept}
                disabled={busy}
                heading={t.file}
                inputLabel={t.file}
                guidance={t.guidance}
                preview={selection?.preview ?? null}
                previewAlt={t.preview}
                t={t}
                onSelect={select}
                onClear={clear}
              />
            )}
            {error && (
              <p role="alert" className="rounded-xl border border-status-danger bg-status-danger/10 px-4 py-3 text-sm font-semibold text-status-danger">
                {error}
              </p>
            )}
            <div className="flex justify-end border-t border-stroke-subtle pt-4">
              <button
                type="submit"
                disabled={busy || selection?.stage !== "ready"}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-primary px-5 text-sm font-semibold text-on-primary transition enabled:hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary disabled:cursor-not-allowed disabled:bg-stroke-subtle disabled:text-text-muted"
              >
                {busy ? t.sending : t.submit}
                <ArrowRightIcon aria-hidden="true" className="size-4" />
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
