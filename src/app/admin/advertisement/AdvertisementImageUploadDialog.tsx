"use client";

import { ArrowRightIcon } from "@radix-ui/react-icons";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const upload = useRef<AbortController | null>(null);
  useEffect(() => () => upload.current?.abort(), []);

  const clear = () => {
    setSelection(null);
    setError(null);
  };

  const select = (files: FileList | null) => {
    if (!files?.length || selection || upload.current) return;
    const file = files[0];
    if (files.length !== 1 || !validateAdvertisementFile(file)) {
      setError(t.invalid);
      return;
    }
    setError(null);
    setSelection({ stage: "reading" });
    readFileAsDataUrl(file).then(source => {
      setSelection({ stage: "cropping", source });
    }).catch(() => {
      setSelection(null);
      setError(t.readFailed);
    });
  };

  const confirmCrop = (preview: string) => {
    const payload = advertisementCropPayload(preview);
    if (payload.error) {
      setError(t[payload.error]);
      return;
    }
    setError(null);
    setSelection({ stage: "ready", preview, base64: payload.base64 });
  };

  const send = async () => {
    if (upload.current || selection?.stage !== "ready") return;
    const controller = new AbortController();
    upload.current = controller;
    setBusy(true);
    setError(null);
    const result = await uploadAdvertisementImage(selection.base64, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (result.ok) {
      onUploaded();
      return;
    }
    upload.current = null;
    setBusy(false);
    setError([401, 403].includes(result.status) ? t.forbidden : result.status === 422 ? t.invalidImage : t.uploadFailed);
  };

  return (
    <Dialog.Root open onOpenChange={open => { if (!open && !upload.current) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-[1.5rem] border border-stroke-subtle bg-surface-raised text-text-strong shadow-soft"
          onEscapeKeyDown={event => { if (upload.current) event.preventDefault(); }}
          onPointerDownOutside={event => { if (upload.current) event.preventDefault(); }}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-stroke-subtle px-4 py-3 sm:px-6 sm:py-4">
            <Dialog.Title className="text-xl font-semibold">{t.title}</Dialog.Title>
            <Dialog.Description className="sr-only">{t.guidance}</Dialog.Description>
            <Dialog.Close disabled={busy} className="shrink-0 rounded-full border border-stroke-subtle px-4 py-2 text-sm font-semibold transition hover:bg-brand-highlight/30 disabled:opacity-60">
              {t.close}
            </Dialog.Close>
          </div>
          <form className="grid min-h-0 gap-5 overflow-y-auto overscroll-contain px-4 py-5 sm:px-6" onSubmit={event => { event.preventDefault(); void send(); }}>
            {selection?.stage === "cropping" ? (
              <ImageCropper
                size="compact"
                sourceDataUrl={selection.source}
                t={t.cropper}
                onCancel={clear}
                onConfirm={confirmCrop}
                onError={setError}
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
