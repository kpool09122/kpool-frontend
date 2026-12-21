"use client";

import Image from "next/image";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";
import { readAdvertisementFile, uploadAdvertisementImage, validateAdvertisementFile } from "@/gateways/advertisement/advertisementImages";
import type { I18nDictionary } from "@/i18n/dictionaries";

type ImageText = I18nDictionary["admin"]["advertisement"]["images"];
export function AdvertisementImageUploadDialog({ t, onClose, onUploaded }: { t: ImageText; onClose: () => void; onUploaded: () => void }) {
  const [selection, setSelection] = useState<{ file: File; preview: string } | null>(null);
  const [error, setError] = useState<keyof ImageText | null>(null);
  const [busy, setBusy] = useState(false);
  const operation = useRef({ alive: false, busy: false, preview: null as string | null, abort: new AbortController() });
  useEffect(() => {
    const token = { alive: true, busy: false, preview: null as string | null, abort: new AbortController() };
    operation.current = token;
    return () => { token.alive = false; token.abort.abort(); if (token.preview) URL.revokeObjectURL(token.preview); };
  }, []);
  const send = async () => {
    const token = operation.current;
    if (!token.alive || token.busy || !selection) return;
    token.busy = true; setBusy(true); setError(null);
    const base64 = await readAdvertisementFile(selection.file);
    if (!token.alive) return;
    if (!base64) { token.busy = false; setBusy(false); setError("readFailed"); return; }
    const result = await uploadAdvertisementImage(base64, { signal: token.abort.signal });
    if (!token.alive) return;
    if (result.ok) { onUploaded(); return; }
    setError([401, 403].includes(result.status) ? "forbidden" : result.status === 422 ? "invalidImage" : "uploadFailed");
    token.busy = false; setBusy(false);
  };
  return <Dialog.Root open onOpenChange={open => { if (!open && !operation.current.busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 space-y-4 overflow-y-auto rounded-xl border border-stroke-subtle bg-surface-raised p-5 text-text-strong shadow-xl" onEscapeKeyDown={event => { if (operation.current.busy) event.preventDefault(); }} onPointerDownOutside={event => { if (operation.current.busy) event.preventDefault(); }}>
        <Dialog.Title className="text-xl font-semibold">{t.title}</Dialog.Title>
        <Dialog.Description className="text-sm leading-6 text-text-muted">{t.rights}</Dialog.Description>
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void send(); }}>
          <p id="advertisement-image-guidance" className="text-sm leading-6 text-text-muted">{t.guidance}</p>
          <label className="block space-y-2"><span>{t.file}</span><input aria-describedby="advertisement-image-guidance" type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} className="block w-full rounded-lg border border-stroke-subtle p-2" onChange={event => {
            if (operation.current.busy) return;
            const files = event.currentTarget.files;
            if (operation.current.preview) URL.revokeObjectURL(operation.current.preview);
            operation.current.preview = null; setSelection(null); setError(null);
            if (!files?.length) return;
            const file = files[0];
            if (files.length !== 1 || !validateAdvertisementFile(file)) { setError("invalid"); return; }
            const preview = URL.createObjectURL(file); operation.current.preview = preview; setSelection({ file, preview });
          }} /></label>
          {selection ? <Image src={selection.preview} alt={t.preview} width={480} height={280} unoptimized className="max-h-64 w-full object-contain" /> : null}
          {error ? <p role="alert" className="text-sm">{t[error]}</p> : null}
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60">{t.close}</button>
            <button type="submit" disabled={busy || !selection} className="rounded-lg bg-brand-primary px-4 py-2 font-semibold text-on-primary disabled:opacity-60">{busy ? t.sending : t.submit}</button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
