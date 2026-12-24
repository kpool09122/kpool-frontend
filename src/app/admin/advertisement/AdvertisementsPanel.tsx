"use client";

import { AdvertisementDeleteDialog } from "./AdvertisementDeleteDialog";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { advertisementErrorStatus, updateAdvertisement, createAdvertisement, fetchAdvertisement, fetchAdvertisements, parseAdvertisementForm, type Advertisement, type AdvertisementForm, type AdvertisementSummary } from "@/gateways/advertisement/advertisements";
import { fetchAdvertisementImages } from "@/gateways/advertisement/advertisementImages";
import { useAuthStore } from "@/gateways/auth/authStore";
import { getAdminAccountScope } from "../accountScope";
import { useAdmin } from "../AdminProvider";
import { WikiSearchSelect } from "../WikiSearchSelect";
import { AdvertisementThumbnail } from "./AdvertisementImagesPanel";

const root = "/admin/advertisement/advertisements";
const button = "rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60";
const primaryButton = "rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:brightness-105";
const backButton = "inline-flex rounded-lg border border-stroke-subtle px-5 py-2.5 text-sm font-semibold text-text-strong transition hover:border-brand-primary";
const field = "w-full min-w-0 rounded-lg border border-stroke-subtle bg-surface-base px-3 py-2";
const queryOptions = { retry: false, gcTime: 0, staleTime: 0, refetchOnWindowFocus: false } as const;
const imageFields = [
  { key: "imageIdentifier", label: "desktopImage" },
  { key: "mobileImageIdentifier", label: "mobileImage" },
] as const;
type Permissions = { scope: string; canRead: boolean; canCreate: boolean; canUpdate: boolean; canDelete: boolean; canReadImages: boolean };
function ErrorMessage({ status }: { status: number }) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  return <p role="alert">{[401, 403].includes(status) ? text.forbidden : status === 404 ? text.missing : text.failed}</p>;
}
export function AdvertisementsPanel(props: Permissions) {
  const pathname = usePathname(); const { t } = useAdmin(); const text = t.advertisement.records;
  if (pathname === `${root}/new`) return props.canCreate ? <AdvertisementFormEditor key={props.scope} {...props} /> : <p role="alert">{text.createForbidden}</p>;
  const identifier = pathname.startsWith(`${root}/`) ? pathname.slice(root.length + 1) : null;
  return <section aria-label={identifier ? text.detail : text.tab} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">{identifier ? text.detail : text.tab}</h2>
      {identifier ? (
        <Link className={backButton} href={root}>{text.back}</Link>
      ) : props.canCreate ? (
        <Link className={primaryButton} href={`${root}/new`}>
          {text.create}
        </Link>
      ) : null}
    </header>
    {!props.canRead ? <p role="alert">{text.forbidden}</p> : identifier ? <AdvertisementDetail key={`${props.scope}:${identifier}`} identifier={identifier} {...props} /> : <AdvertisementList scope={props.scope} />}
  </section>;
}
function AdvertisementPreviews({ item }: { item: AdvertisementSummary }) {
  const { t } = useAdmin();
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {imageFields.map(({ key, label }) => (
        <figure key={key} className="min-w-0 overflow-hidden rounded-lg border border-stroke-subtle bg-surface-base">
          <figcaption className="border-b border-stroke-subtle px-3 py-2 text-sm font-semibold">
            {t.advertisement.records[label]}
          </figcaption>
          <div className="p-3">
            <AdvertisementThumbnail identifier={item[key]} t={t.advertisement.images} />
          </div>
        </figure>
      ))}
    </div>
  );
}

function AdvertisementStatus({ status }: { status: AdvertisementSummary["status"] }) {
  const { t } = useAdmin();
  return <span className="inline-flex shrink-0 rounded-full border border-stroke-subtle bg-surface-base px-3 py-1 text-xs font-semibold text-text-strong">{t.advertisement.records[status]}</span>;
}

function AdvertisementFacts({ item }: { item: Advertisement }) {
  const { t, locale } = useAdmin();
  const text = t.advertisement.records;
  const usd = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
  const dateTime = (value: string) => <time dateTime={value}>{new Date(value).toLocaleString(locale)}</time>;
  const rows: [label: string, value: ReactNode][] = [
    [text.cpc, usd.format(item.cpc / 100)],
    [text.budget, usd.format(item.budget / 100)],
    [text.starts, dateTime(item.startsAt)],
    [text.ends, dateTime(item.endsAt)],
    [text.destination, item.destinationUrl],
    [text.autoRenew, item.autoRenew ? text.yes : text.no],
  ];

  return (
    <dl className="min-w-0 divide-y divide-stroke-subtle rounded-lg border border-stroke-subtle text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="grid min-w-0 gap-x-3 gap-y-1 px-3 py-2.5 min-[420px]:grid-cols-[8rem_minmax(0,1fr)]">
          <dt className="text-text-muted">{label}</dt>
          <dd className="min-w-0 wrap-anywhere font-medium text-text-strong">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function AdvertisementList({ scope }: Pick<Permissions, "scope">) {
  const { t, locale } = useAdmin(); const text = t.advertisement.records;
  const list = useInfiniteQuery({ queryKey: ["advertisement-records", scope, "list"], initialPageParam: null as string | null, queryFn: ({ pageParam, signal }) => fetchAdvertisements({ cursor: pageParam, signal }), getNextPageParam: page => page.nextCursor, ...queryOptions });
  const items = list.data?.pages.flatMap(page => page.advertisements) ?? [];
  const unique = items.filter((item, index) => items.findIndex(other => other.advertisementIdentifier === item.advertisementIdentifier) === index);
  const denied = list.isError && [401,403].includes(advertisementErrorStatus(list.error));
  const usd = new Intl.NumberFormat(locale, { style: "currency", currency: "USD" });
  const dateTime = new Intl.DateTimeFormat(locale, { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  return <>
    {list.isPending ? <p role="status">{text.loading}</p> : null}
    {list.isError ? <div><ErrorMessage status={advertisementErrorStatus(list.error)} /><button type="button" className={button} disabled={list.isFetching} onClick={() => { void list.refetch(); }}>{t.advertisement.retry}</button></div> : null}
    {!list.isPending && !list.isError && !unique.length ? <p role="status">{text.empty}</p> : null}
    {!denied && unique.length > 0 ? (
      <div role="region" aria-label={text.tab} tabIndex={0} className="max-w-full overflow-x-auto rounded-lg border border-stroke-subtle focus-visible:outline-2 focus-visible:outline-brand-primary">
        <table className="w-full text-left text-sm whitespace-nowrap text-text-strong">
          <thead className="border-b border-stroke-subtle bg-surface-base text-text-muted">
            <tr>
              {[text.targetWiki, text.status, text.cpc, text.budget, text.starts, text.ends].map(label => (
                <th key={label} scope="col" className="px-3 py-2.5 font-semibold">{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stroke-subtle [&_td]:px-3 [&_td]:py-2.5">
            {unique.map(item => (
              <tr key={item.advertisementIdentifier} className="hover:bg-surface-base">
                <th scope="row" className="px-3 py-2.5 font-semibold">
                  <Link className="underline decoration-stroke-subtle underline-offset-4 hover:text-brand-primary" href={`${root}/${item.advertisementIdentifier}`}>
                    {item.wikiName?.trim() || text.unknownWiki}
                  </Link>
                </th>
                <td><AdvertisementStatus status={item.status} /></td>
                <td>{usd.format(item.cpc / 100)}</td>
                <td>{usd.format(item.budget / 100)}</td>
                <td><time dateTime={item.startsAt}>{dateTime.format(new Date(item.startsAt))}</time></td>
                <td><time dateTime={item.endsAt}>{dateTime.format(new Date(item.endsAt))}</time></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : null}
    {!denied && list.hasNextPage ? <button type="button" className={button} disabled={list.isFetching} onClick={() => { void list.fetchNextPage(); }}>{list.isFetchingNextPage ? text.loading : t.advertisement.images.more}</button> : null}
  </>;
}
function AdvertisementDetail({ identifier, ...props }: Permissions & { identifier: string }) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  const deleteButton = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const client = useQueryClient();
  const detail = useQuery({ queryKey: ["advertisement-records", props.scope, "detail", identifier], queryFn: ({ signal }) => fetchAdvertisement(identifier, { signal }), ...queryOptions });
  if (detail.isPending) return <p role="status">{text.loading}</p>;
  if (detail.isError) return <div><ErrorMessage status={advertisementErrorStatus(detail.error)} /><button type="button" className={button} disabled={detail.isFetching} onClick={() => { void detail.refetch(); }}>{t.advertisement.retry}</button></div>;
  if (!detail.data) return null;

  const item = detail.data;
  if (editing && props.canUpdate && item.status === "unpublished") return <AdvertisementFormEditor {...props} item={item} onCancel={() => setEditing(false)} onSaved={updated => {
    client.setQueryData(["advertisement-records", props.scope, "detail", identifier], updated);
    void client.invalidateQueries({ queryKey: ["advertisement-records", props.scope, "list"] });
    setEditing(false);
  }} />;
  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stroke-subtle pb-4">
        <div className="min-w-0">
          <p className="text-sm text-text-muted">{text.targetWiki}</p>
          <h3 className="mt-1 wrap-anywhere text-lg font-semibold text-text-strong">{item.wikiName?.trim() || text.unknownWiki}</h3>
        </div>
        <AdvertisementStatus status={item.status} />
      </div>
      {props.canDelete && item.status === "unpublished" ? <button type="button" ref={deleteButton} className={button} onClick={() => setDeleting(true)}>{text.delete}</button> : null}
      {deleting && props.canDelete && item.status === "unpublished" ? <AdvertisementDeleteDialog returnFocus={deleteButton} item={item} scope={props.scope} onClose={() => setDeleting(false)} /> : null}
      {props.canUpdate && item.status === "unpublished" ? <button type="button" className={button} onClick={() => setEditing(true)}>{text.edit}</button> : null}
      <div className={`grid min-w-0 items-start gap-5${props.canReadImages ? " lg:grid-cols-2" : ""}`}>
        <AdvertisementFacts item={item} />
        {props.canReadImages ? <AdvertisementPreviews item={item} /> : null}
      </div>
    </div>
  );
}
const localDateTime = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
};
function AdvertisementFormEditor({ scope, canReadImages, item, onCancel, onSaved }: Permissions & { item?: Advertisement; onCancel?: () => void; onSaved?: (item: Advertisement) => void }) {
  const { t, locale, currentIdentity } = useAdmin(); const text = t.advertisement.records;
  const router = useRouter(); const client = useQueryClient();
  const [form, setForm] = useState<AdvertisementForm>(() => item ? { wikiIdentifier: item.wikiIdentifier, imageIdentifier: item.imageIdentifier, mobileImageIdentifier: item.mobileImageIdentifier, destinationUrl: item.destinationUrl, cpc: (item.cpc / 100).toFixed(2), budget: (item.budget / 100).toFixed(2), startsAt: localDateTime(item.startsAt), endsAt: localDateTime(item.endsAt), autoRenew: item.autoRenew } : { wikiIdentifier: "", imageIdentifier: "", mobileImageIdentifier: "", destinationUrl: "", cpc: "", budget: "", startsAt: "", endsAt: "", autoRenew: false });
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
    if (item) {
      const result = await updateAdvertisement(item.advertisementIdentifier, payload, { signal: controller.signal });
      if (controller.signal.aborted || !stillCurrent()) return;
      pending.current = null; setSaving(false);
      if (!result.ok) { setError(result.status); return; }
      onSaved?.({ ...item, ...result.advertisement });
      return;
    }
    const result = await createAdvertisement(payload, { signal: controller.signal });
    if (controller.signal.aborted || !stillCurrent()) return;
    pending.current = null; setSaving(false);
    if (!result.ok) { setError(result.status); return; }
    void client.invalidateQueries({ queryKey: ["advertisement-records", scope] });
    router.push(`${root}/${result.identifier}`);
  };
  const inputs = [
    ["destinationUrl", text.destination, "url"],
    ["cpc", text.cpc, "text", "decimal"],
    ["budget", text.budget, "text", "decimal"],
    ["startsAt", text.starts, "datetime-local"],
    ["endsAt", text.ends, "datetime-local"],
  ] as const;
  const selectable = images.data?.pages.flatMap(page => page.images) ?? [];
  const unique = selectable.filter((item, index) => selectable.findIndex(other => other.imageIdentifier === item.imageIdentifier) === index);
  return <section aria-label={item ? text.editTitle : text.createTitle} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">{item ? text.editTitle : text.createTitle}</h2>
      {item ? <button type="button" className={button} disabled={saving} onClick={onCancel}>{text.cancel}</button> : <Link className={backButton} href={root}>{text.back}</Link>}
    </header>
    <form onSubmit={submit} className="min-w-0 space-y-5"><fieldset disabled={saving || saveDenied} className="min-w-0 space-y-5">
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          {item ? <p>{text.targetWiki}: {item.wikiName?.trim() || text.unknownWiki}</p> : <WikiSearchSelect
            label={text.targetWiki}
            labelClassName="text-base"
            mode="wiki"
            disabled={saving || saveDenied}
            onSelectionChange={(identifier) => change("wikiIdentifier", identifier ?? "")}
          />}
        </div>
        {inputs.map(([key, label, type, inputMode]) => (
          <label key={key} className="min-w-0 space-y-2">
            <span>{label}</span>
            <input
              required
              type={type}
              step={type === "datetime-local" ? 1 : undefined}
              className={field}
              value={form[key]}
              inputMode={inputMode}
              placeholder={inputMode === "decimal" ? text.amountPlaceholder : undefined}
              onChange={event => change(key, event.target.value)}
            />
          </label>
        ))}
      </div>
      {item && canReadImages ? <AdvertisementPreviews item={{ ...item, imageIdentifier: form.imageIdentifier, mobileImageIdentifier: form.mobileImageIdentifier }} /> : null}
      <fieldset className="min-w-0 space-y-3"><legend>{text.image}</legend>
        {!canReadImages ? <p role="alert">{text.imageForbidden}</p> : <>
          {images.isPending ? <p role="status">{t.advertisement.images.loading}</p> : null}
          {images.isError ? <div role="alert"><p>{imageDenied ? t.advertisement.images.forbidden : t.advertisement.images.loadFailed}</p><button type="button" className={button} disabled={images.isFetching} onClick={() => { void images.refetch(); }}>{t.advertisement.retry}</button></div> : null}
          {!images.isPending && !images.isError && !unique.length ? <p role="status">{t.advertisement.images.empty}</p> : null}
          {!imageDenied ? (
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {unique.map(image => {
                const uploadedAt = new Date(image.uploadedAt).toLocaleString(locale);
                return (
                  <div key={image.imageIdentifier} className="min-w-0 space-y-2 rounded-lg border border-stroke-subtle p-3">
                    <AdvertisementThumbnail identifier={image.imageIdentifier} t={t.advertisement.images} />
                    <p className="text-sm text-text-muted">
                      {t.advertisement.images.uploadedAt}{" "}
                      <time dateTime={image.uploadedAt}>{uploadedAt}</time>
                    </p>
                    <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
                      {imageFields.map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={key}
                            aria-label={`${text[label]}, ${t.advertisement.images.uploadedAt} ${uploadedAt}`}
                            required={!item}
                            checked={form[key] === image.imageIdentifier}
                            onChange={() => change(key, image.imageIdentifier)}
                          />
                          {text[label]}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
          {!imageDenied && images.hasNextPage ? <button type="button" className={button} disabled={images.isFetching} onClick={() => { void images.fetchNextPage(); }}>{t.advertisement.images.more}</button> : null}
        </>}
      </fieldset>
      <label className="flex gap-2"><input type="checkbox" checked={form.autoRenew} onChange={event => change("autoRenew",event.target.checked)} />{text.autoRenew}</label>
      <button
        type="submit"
        className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-60`}
        disabled={(!item && (!canReadImages || imageDenied)) || !form.imageIdentifier || !form.mobileImageIdentifier || !form.wikiIdentifier}
      >
        {item ? (saving ? text.saving : text.save) : (saving ? text.creatingDraft : text.createDraft)}
      </button>
    </fieldset>
    {error ? <p role="alert">{error === 422 ? text.invalid : [401,403].includes(error) ? (item ? text.mutationForbidden : text.createForbidden) : error === 409 ? text.conflict : error === 404 ? text.missing : text.saveFailed}</p> : null}
    </form>
  </section>;
}
