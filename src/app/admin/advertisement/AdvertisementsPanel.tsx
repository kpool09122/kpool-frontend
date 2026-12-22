"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { advertisementErrorStatus, createAdvertisement, fetchAdvertisement, fetchAdvertisements, parseAdvertisementForm, type AdvertisementForm, type AdvertisementSummary } from "@/gateways/advertisement/advertisements";
import { fetchAdvertisementImages } from "@/gateways/advertisement/advertisementImages";
import { useAuthStore } from "@/gateways/auth/authStore";
import { getAdminAccountScope } from "../accountScope";
import { useAdmin } from "../AdminProvider";
import { AdvertisementThumbnail } from "./AdvertisementImagesPanel";

const root = "/admin/advertisement/advertisements";
const button = "rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60";
const field = "w-full min-w-0 rounded-lg border border-stroke-subtle bg-surface-base px-3 py-2";
const queryOptions = { retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false } as const;
type Permissions = { scope: string; canRead: boolean; canCreate: boolean; canReadImages: boolean };
function ErrorMessage({ status }: { status: number }) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  return <p role="alert">{[401, 403].includes(status) ? text.forbidden : status === 404 ? text.missing : text.failed}</p>;
}
export function AdvertisementsPanel(props: Permissions) {
  const pathname = usePathname(); const { t } = useAdmin(); const text = t.advertisement.records;
  if (pathname === `${root}/new`) return props.canCreate ? <AdvertisementCreateForm key={props.scope} {...props} /> : <p role="alert">{text.createForbidden}</p>;
  const identifier = pathname.startsWith(`${root}/`) ? pathname.slice(root.length + 1) : null;
  return <section aria-label={text.tab} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-semibold">{identifier ? text.detail : text.tab}</h2>{props.canCreate ? <Link className={button} href={`${root}/new`}>{text.create}</Link> : null}</header>
    {!props.canRead ? <p role="alert">{text.forbidden}</p> : identifier ? <AdvertisementDetail key={`${props.scope}:${identifier}`} identifier={identifier} {...props} /> : <AdvertisementList {...props} />}
  </section>;
}
function AdvertisementSettings({ item, canReadImages }: { item: AdvertisementSummary; canReadImages: boolean }) {
  const { t, locale } = useAdmin(); const text = t.advertisement.records;
  const usd = (amount: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "USD" }).format(amount / 100);
  return <div className="min-w-0 space-y-3">
    {canReadImages ? <AdvertisementThumbnail identifier={item.imageIdentifier} t={t.advertisement.images} /> : null}
    <p className="font-semibold">{text[item.status]}</p>
    <dl className="grid min-w-0 gap-2 break-all text-sm sm:grid-cols-[auto_1fr]">
      <dt>{text.wiki}</dt><dd>{item.wikiIdentifier}</dd><dt>{text.image}</dt><dd>{item.imageIdentifier}</dd>
      <dt>{text.cpc}</dt><dd>{usd(item.cpc)}</dd><dt>{text.budget}</dt><dd>{usd(item.budget)}</dd>
      <dt>{text.starts}</dt><dd><time dateTime={item.startsAt}>{new Date(item.startsAt).toLocaleString(locale)}</time></dd>
      <dt>{text.ends}</dt><dd><time dateTime={item.endsAt}>{new Date(item.endsAt).toLocaleString(locale)}</time></dd>
    </dl>
  </div>;
}
function AdvertisementList(props: Permissions) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  const list = useInfiniteQuery({ queryKey: ["advertisement-records", props.scope, "list"], initialPageParam: null as string | null, queryFn: ({ pageParam, signal }) => fetchAdvertisements({ cursor: pageParam, signal }), getNextPageParam: page => page.nextCursor, ...queryOptions });
  const items = list.data?.pages.flatMap(page => page.advertisements) ?? [];
  const unique = items.filter((item, index) => items.findIndex(other => other.advertisementIdentifier === item.advertisementIdentifier) === index);
  const denied = list.isError && [401,403].includes(advertisementErrorStatus(list.error));
  return <>
    {list.isPending ? <p role="status">{text.loading}</p> : null}
    {list.isError ? <div><ErrorMessage status={advertisementErrorStatus(list.error)} /><button type="button" className={button} disabled={list.isFetching} onClick={() => { void list.refetch(); }}>{t.advertisement.retry}</button></div> : null}
    {!list.isPending && !list.isError && !unique.length ? <p role="status">{text.empty}</p> : null}
    {!denied ? <ul className="grid min-w-0 gap-4 lg:grid-cols-2">{unique.map(item => <li key={item.advertisementIdentifier} className="min-w-0 space-y-3 rounded-lg border border-stroke-subtle p-4"><Link className="block break-all underline" href={`${root}/${item.advertisementIdentifier}`}>{item.advertisementIdentifier}</Link><AdvertisementSettings item={item} canReadImages={props.canReadImages} /></li>)}</ul> : null}
    {!denied && list.hasNextPage ? <button type="button" className={button} disabled={list.isFetching} onClick={() => { void list.fetchNextPage(); }}>{list.isFetchingNextPage ? text.loading : t.advertisement.images.more}</button> : null}
  </>;
}
function AdvertisementDetail({ identifier, ...props }: Permissions & { identifier: string }) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  const detail = useQuery({ queryKey: ["advertisement-records", props.scope, "detail", identifier], queryFn: ({ signal }) => fetchAdvertisement(identifier, { signal }), ...queryOptions });
  return <>
    <Link className="inline-block underline" href={root}>{text.back}</Link>
    {detail.isPending ? <p role="status">{text.loading}</p> : detail.isError ? <div><ErrorMessage status={advertisementErrorStatus(detail.error)} /><button type="button" className={button} disabled={detail.isFetching} onClick={() => { void detail.refetch(); }}>{t.advertisement.retry}</button></div> : detail.data ? <>
      <p className="break-all">{detail.data.advertisementIdentifier}</p><AdvertisementSettings item={detail.data} canReadImages={props.canReadImages} />
      <dl className="space-y-2 break-all"><dt>{text.destination}</dt><dd>{detail.data.destinationUrl}</dd><dt>{text.autoRenew}</dt><dd>{detail.data.autoRenew ? text.yes : text.no}</dd></dl>
    </> : null}
  </>;
}
function AdvertisementCreateForm({ scope, canReadImages }: Permissions) {
  const { t, currentIdentity } = useAdmin(); const text = t.advertisement.records;
  const router = useRouter(); const client = useQueryClient();
  const [form, setForm] = useState<AdvertisementForm>({ wikiIdentifier: "", imageIdentifier: "", destinationUrl: "", cpc: "", budget: "", startsAt: "", endsAt: "", autoRenew: false });
  const [saving, setSaving] = useState(false); const [error, setError] = useState<number | null>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); }, []);
  const session = useAuthStore.getState().sessionVersion;
  const stillCurrent = () => { const auth = useAuthStore.getState(); return auth.identity && getAdminAccountScope(auth.identity) === getAdminAccountScope(currentIdentity) && auth.sessionVersion === session; };
  const images = useInfiniteQuery({ queryKey: ["advertisement-records", scope, "image-picker"], initialPageParam: null as string | null, queryFn: ({ pageParam, signal }) => fetchAdvertisementImages({ cursor: pageParam, signal }), getNextPageParam: page => page.nextCursor, enabled: canReadImages, ...queryOptions });
  const imageDenied = images.isError && [401,403].includes(advertisementErrorStatus(images.error));
  const saveDenied = error === 401 || error === 403;
  const change = (key: keyof AdvertisementForm, value: string | boolean) => setForm(previous => ({ ...previous, [key]: value }));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (pending.current || saveDenied || !stillCurrent()) return;
    const payload = parseAdvertisementForm(form); if (!payload) { setError(422); return; }
    const controller = new AbortController(); pending.current = controller; setSaving(true); setError(null);
    const result = await createAdvertisement(payload, { signal: controller.signal });
    if (controller.signal.aborted || !stillCurrent()) return;
    pending.current = null; setSaving(false);
    if (!result.ok) { setError(result.status); return; }
    void client.invalidateQueries({ queryKey: ["advertisement-records", scope] });
    router.push(`${root}/${result.identifier}`);
  };
  const inputs = [ ["wikiIdentifier", text.wiki, "text"], ["destinationUrl", text.destination, "url"], ["cpc", text.cpc, "text"], ["budget", text.budget, "text"], ["startsAt", text.starts, "datetime-local"], ["endsAt", text.ends, "datetime-local"] ] as const;
  const selectable = images.data?.pages.flatMap(page => page.images) ?? [];
  const unique = selectable.filter((item, index) => selectable.findIndex(other => other.imageIdentifier === item.imageIdentifier) === index);
  return <section aria-label={text.create} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
    <h2 className="text-xl font-semibold">{text.create}</h2><Link href={root} className="underline">{text.back}</Link><p>{text.note}</p>
    <form onSubmit={submit} className="min-w-0 space-y-5"><fieldset disabled={saving || saveDenied} className="min-w-0 space-y-5">
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">{inputs.map(([key,label,type]) => <label key={key} className="min-w-0 space-y-2"><span>{label}</span><input required type={type} className={field} value={form[key]} inputMode={key === "cpc" || key === "budget" ? "decimal" : undefined} onChange={event => change(key,event.target.value)} /></label>)}</div>
      <fieldset className="min-w-0 space-y-3"><legend>{text.image}</legend>
        {!canReadImages ? <p role="alert">{text.imageForbidden}</p> : <>
          {images.isPending ? <p role="status">{t.advertisement.images.loading}</p> : null}
          {images.isError ? <div role="alert"><p>{imageDenied ? t.advertisement.images.forbidden : t.advertisement.images.loadFailed}</p><button type="button" className={button} disabled={images.isFetching} onClick={() => { void images.refetch(); }}>{t.advertisement.retry}</button></div> : null}
          {!images.isPending && !images.isError && !unique.length ? <p role="status">{t.advertisement.images.empty}</p> : null}
          {!imageDenied ? <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">{unique.map(image => <label key={image.imageIdentifier} className="min-w-0 rounded-lg border border-stroke-subtle p-3"><input type="radio" name="advertisement-image" required checked={form.imageIdentifier === image.imageIdentifier} onChange={() => change("imageIdentifier", image.imageIdentifier)} /><span className="ml-2 break-all">{image.imageIdentifier}</span><AdvertisementThumbnail identifier={image.imageIdentifier} t={t.advertisement.images} /></label>)}</div> : null}
          {!imageDenied && images.hasNextPage ? <button type="button" className={button} disabled={images.isFetching} onClick={() => { void images.fetchNextPage(); }}>{t.advertisement.images.more}</button> : null}
        </>}
      </fieldset>
      <label className="flex gap-2"><input type="checkbox" checked={form.autoRenew} onChange={event => change("autoRenew",event.target.checked)} />{text.autoRenew}</label>
      <button type="submit" className={button} disabled={!canReadImages || imageDenied || !form.imageIdentifier}>{saving ? text.saving : text.save}</button>
    </fieldset>
    {error ? <p role="alert">{error === 422 ? text.invalid : [401,403].includes(error) ? text.createForbidden : error === 404 ? text.missing : text.saveFailed}</p> : null}
    </form>
  </section>;
}
