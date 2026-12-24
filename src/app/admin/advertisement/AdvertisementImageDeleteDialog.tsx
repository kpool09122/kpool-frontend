"use client";

import { Dialog } from "radix-ui";
import type { ReactNode } from "react";
import { useScopedMutation } from "../useScopedMutation";
import { deleteAdvertisementImage } from "@/gateways/advertisement/advertisementImages";
import type { I18nDictionary } from "@/i18n/dictionaries";

type ImageText = I18nDictionary["admin"]["advertisement"]["images"];

export function AdvertisementImageDeleteDialog({ identifier, t, children, onClose, onDeleted }: {
  identifier: string; t: ImageText; children: ReactNode; onClose: () => void; onDeleted: () => void;
}) {
  const { run, isRunning, isPending, data: failure, isError } = useScopedMutation(async signal => {
    const result = await deleteAdvertisementImage(identifier, { signal });
    if (result.ok && !signal.aborted) onDeleted();
    if (!result.ok) return result;
  });
  const status = failure?.status;
  const message = failure?.message ?? (status === 409 ? t.imageInUse : status === 401 || status === 403 ? t.deleteForbidden : t.deleteFailed);
  return <Dialog.Root open onOpenChange={open => { if (!open && !isRunning()) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-stroke-subtle bg-surface-raised p-5 text-text-strong shadow-soft"
        onEscapeKeyDown={event => { if (isRunning()) event.preventDefault(); }}
        onPointerDownOutside={event => { if (isRunning()) event.preventDefault(); }}>
        <Dialog.Title className="text-xl font-semibold">{t.deleteTitle}</Dialog.Title>
        <Dialog.Description className="my-4 text-sm">{t.deleteDescription}</Dialog.Description>
        {children}
        {isError || failure ? <p role="alert" className="my-4 text-sm text-status-danger">{message}</p> : null}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" autoFocus disabled={isPending} className="rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60" onClick={onClose}>{t.deleteCancel}</button>
          <button type="button" disabled={isPending} className="rounded-lg bg-status-danger px-4 py-2 font-semibold text-on-primary disabled:opacity-60" onClick={() => run()}>{isPending ? t.deleting : t.delete}</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
