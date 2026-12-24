"use client";

import type { RefObject } from "react";
import { Dialog } from "radix-ui";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useAdmin } from "../AdminProvider";
import { useScopedMutation } from "../useScopedMutation";
import { useAuthStore } from "@/gateways/auth/authStore";
import { getAdminAccountScope } from "../accountScope";
import { deleteAdvertisement, type Advertisement } from "@/gateways/advertisement/advertisements";

export function AdvertisementDeleteDialog({ item, scope, onClose, returnFocus }: { item: Advertisement; scope: string; onClose: () => void; returnFocus: RefObject<HTMLButtonElement | null> }) {
  const { t, currentIdentity } = useAdmin(); const text = t.advertisement.records;
  const router = useRouter(); const client = useQueryClient();
  const session = useAuthStore.getState().sessionVersion;
  const { run, isRunning, isPending, data: status, isError } = useScopedMutation(async signal => {
    const isCurrent = () => {
      const auth = useAuthStore.getState();
      return !signal.aborted && auth.identity && getAdminAccountScope(auth.identity) === getAdminAccountScope(currentIdentity) && auth.sessionVersion === session;
    };
    if (!isCurrent()) return;
    const result = await deleteAdvertisement(item.advertisementIdentifier, { signal });
    if (!isCurrent()) return;
    if (!result.ok) return result.status;
    client.removeQueries({ queryKey: ["advertisement-records", scope, "detail", item.advertisementIdentifier], exact: true });
    void client.invalidateQueries({ queryKey: ["advertisement-records", scope, "list"] });
    router.push("/admin/advertisement/advertisements");
  });
  const denied = status === 401 || status === 403;
  return <Dialog.Root open onOpenChange={open => { if (!open && !isRunning()) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-50 bg-black/55" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-stroke-subtle bg-surface-raised p-5 text-text-strong shadow-soft"
        onCloseAutoFocus={event => { event.preventDefault(); returnFocus.current?.focus(); }}
        onEscapeKeyDown={event => { if (isRunning()) event.preventDefault(); }} onPointerDownOutside={event => { if (isRunning()) event.preventDefault(); }}>
        <Dialog.Title className="text-xl font-semibold">{text.deleteTitle}</Dialog.Title>
        <Dialog.Description className="my-4 text-sm">{text.deleteDescription}</Dialog.Description>
        <p className="wrap-anywhere">{text.targetWiki}: {item.wikiName?.trim() || text.unknownWiki}</p>
        <p className="wrap-anywhere">{item.destinationUrl}</p>
        {isError || status !== undefined ? <p role="alert" className="my-4">{denied ? text.mutationForbidden : status === 409 ? text.conflict : status === 404 ? text.missing : text.deleteFailed}</p> : null}
        <div className="mt-5 flex justify-end gap-3">
          <button type="button" autoFocus disabled={isPending} className="rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60" onClick={onClose}>{text.cancel}</button>
          <button type="button" disabled={isPending || denied} className="rounded-lg bg-status-danger px-4 py-2 font-semibold text-on-primary disabled:opacity-60" onClick={() => run()}>{isPending ? text.deleting : text.deleteConfirm}</button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
