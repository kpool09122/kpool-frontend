"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { advertisementImageErrorStatus, fetchAdvertisementImageBlob, fetchAdvertisementImages } from "@/gateways/advertisement/advertisementImages";
import { useAdmin } from "../AdminProvider";
import { adminQueryKeys } from "../queryKeys";
import { AdvertisementImageDeleteDialog } from "./AdvertisementImageDeleteDialog";
import { AdvertisementImageUploadDialog } from "./AdvertisementImageUploadDialog";

type ImageText = ReturnType<typeof useAdmin>["t"]["advertisement"]["images"];

// Blobs are local to this mounted account/session workspace, never shared image caches.
export function AdvertisementThumbnail({ identifier, t }: { identifier: string; t: ImageText }) {
  const [source, setSource] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url: string | null = null;
    void fetchAdvertisementImageBlob(identifier, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      if (!blob) { setFailed(true); return; }
      url = URL.createObjectURL(blob); setSource(url);
    });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [identifier]);
  return source ? <Image src={source} alt={t.thumbnail} width={320} height={200} unoptimized className="h-40 w-full object-contain" /> : <p role="status" className="grid h-40 place-items-center p-3 text-sm text-text-muted">{failed ? t.imageFailed : t.loading}</p>;
}

export function AdvertisementImagesPanel({ scope, canUpload, canDelete }: { scope: string; canUpload: boolean; canDelete: boolean }) {
  const { t: admin, locale } = useAdmin();
  const t = admin.advertisement.images;
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const client = useQueryClient();
  const key = adminQueryKeys.advertisement.images(scope);
  const list = useInfiniteQuery({
    queryKey: key, initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => fetchAdvertisementImages({ cursor: pageParam, signal }),
    getNextPageParam: page => page.nextCursor,
    retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false,
  });
  const uploadButton = useRef<HTMLButtonElement>(null);
  const forbidden = list.isError && [401, 403].includes(advertisementImageErrorStatus(list.error));
  const images = list.data?.pages.flatMap(page => page.images) ?? [];
  const unique = images.filter((image, index) => images.findIndex(other => other.imageIdentifier === image.imageIdentifier) === index);
  return <section aria-label={t.tab} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">{t.tab}</h2>
      {canUpload && !forbidden ? <button ref={uploadButton} type="button" className="rounded-lg bg-brand-primary px-5 py-2.5 font-semibold text-on-primary" onClick={() => setOpen(true)}>{t.upload}</button> : null}
    </header>
    {list.isPending ? <p role="status">{t.loading}</p> : null}
    {list.isError ? <div role="alert"><p>{forbidden ? t.forbidden : t.loadFailed}</p><button type="button" className="mt-3 rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60" disabled={list.isFetching} onClick={() => { void list.refetch(); }}>{t.retry}</button></div> : null}
    {!list.isPending && !list.isError && unique.length === 0 ? <p role="status">{t.empty}</p> : null}
    {!forbidden ? <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {unique.map(image => <li key={image.imageIdentifier} className="min-w-0 overflow-hidden rounded-lg border border-stroke-subtle p-3">
        <AdvertisementThumbnail identifier={image.imageIdentifier} t={t} />
        <p className="mt-3 text-sm text-text-muted">{t.uploadedAt}: <time dateTime={image.uploadedAt}>{new Date(image.uploadedAt).toLocaleString(locale)}</time></p>
        {canDelete ? <button type="button" className="mt-3 rounded-lg border border-status-danger px-4 py-2 text-status-danger" onClick={event => { deleteTrigger.current = event.currentTarget; setSelected(image.imageIdentifier); }}>{t.delete}</button> : null}
      </li>)}
    </ul> : null}
    {list.hasNextPage && !forbidden ? <button type="button" className="rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60" disabled={list.isFetching} onClick={() => { void list.fetchNextPage(); }}>{list.isFetchingNextPage ? t.loading : t.more}</button> : null}
    {selected && canDelete && !forbidden ? <AdvertisementImageDeleteDialog identifier={selected} t={t} onClose={() => { setSelected(null); deleteTrigger.current?.focus(); }} onDeleted={() => { setSelected(null); heading.current?.focus(); void client.resetQueries({ queryKey: key, exact: true }); }}>
      <AdvertisementThumbnail identifier={selected} t={t} />
    </AdvertisementImageDeleteDialog> : null}
    {open && canUpload && !forbidden ? <AdvertisementImageUploadDialog t={t} onClose={() => { setOpen(false); uploadButton.current?.focus(); }} onUploaded={() => { setOpen(false); uploadButton.current?.focus(); void client.resetQueries({ queryKey: key, exact: true }); }} /> : null}
  </section>;
}
