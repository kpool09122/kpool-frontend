"use client";

import { AdvertisementDeleteDialog } from "./AdvertisementDeleteDialog";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { advertisementEndLimit, advertisementErrorStatus, updateAdvertisement, createAdvertisement, fetchAdvertisement, fetchAdvertisements, parseAdvertisementForm, type Advertisement, type AdvertisementForm, type AdvertisementSummary } from "@/gateways/advertisement/advertisements";
import { fetchAdvertisementImages } from "@/gateways/advertisement/advertisementImages";
import { useAuthStore } from "@/gateways/auth/authStore";
import { getAdminAccountScope } from "../accountScope";
import { useAdmin } from "../AdminProvider";
import { WikiSearchSelect } from "../WikiSearchSelect";
import { AdvertisementThumbnail } from "./AdvertisementImagesPanel";

const root = "/admin/advertisement/advertisements";
const button = "rounded-lg border border-stroke-subtle px-4 py-2 disabled:opacity-60";
const filledButton = "rounded-lg px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:brightness-105";
const primaryButton = `${filledButton} bg-brand-primary`;
const backButton = "inline-flex rounded-lg border border-stroke-subtle px-5 py-2.5 text-sm font-semibold text-text-strong transition hover:border-brand-primary";
const deleteActionButton = `${filledButton} border border-transparent bg-status-danger`;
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

function AdvertisementRecordSection({ title, backLabel, actions, children }: { title: string; backLabel: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Link className={backButton} href={root}>{backLabel}</Link>
          {actions}
        </div>
      </header>
      {children}
    </section>
  );
}

export function AdvertisementsPanel(props: Permissions) {
  const pathname = usePathname(); const searchParams = useSearchParams(); const { t } = useAdmin(); const text = t.advertisement.records;
  const source = searchParams.get("duplicateFrom");
  if (pathname === `${root}/new`) {
    if (!props.canCreate) return <p role="alert">{text.createForbidden}</p>;
    if (source !== null) return props.canRead ? <AdvertisementDuplicate key={`${props.scope}:${source}`} identifier={source} {...props} /> : <p role="alert">{text.forbidden}</p>;
    return <AdvertisementFormEditor key={`${props.scope}:new`} {...props} />;
  }
  const identifier = pathname.startsWith(`${root}/`) ? pathname.slice(root.length + 1) : null;
  if (identifier) {
    return props.canRead ? (
      <AdvertisementDetail key={`${props.scope}:${identifier}`} identifier={identifier} {...props} />
    ) : (
      <AdvertisementRecordSection title={text.detail} backLabel={text.backToList}>
        <p role="alert">{text.forbidden}</p>
      </AdvertisementRecordSection>
    );
  }
  return <section aria-label={text.tab} className="min-w-0 space-y-5 rounded-lg border border-stroke-subtle bg-surface-raised p-4 sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-semibold">{text.tab}</h2>
      {props.canCreate ? (
        <Link className={primaryButton} href={`${root}/new`}>
          {text.create}
        </Link>
      ) : null}
    </header>
    {props.canRead ? <AdvertisementList scope={props.scope} /> : <p role="alert">{text.forbidden}</p>}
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
            <AdvertisementThumbnail key={item[key]} identifier={item[key]} t={t.advertisement.images} />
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
function AdvertisementDuplicate({ identifier, ...props }: Permissions & { identifier: string }) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  const detail = useQuery({ queryKey: ["advertisement-records", props.scope, "duplicate", identifier], queryFn: ({ signal }) => fetchAdvertisement(identifier, { signal }), ...queryOptions });
  if (detail.isSuccess) return <AdvertisementFormEditor {...props} initialValues={detail.data} />;
  return <AdvertisementRecordSection title={text.createTitle} backLabel={text.back}>
    {detail.isPending ? <p role="status">{text.loading}</p> : <div><ErrorMessage status={advertisementErrorStatus(detail.error)} /><button type="button" className={button} disabled={detail.isFetching} onClick={() => { void detail.refetch(); }}>{t.advertisement.retry}</button></div>}
  </AdvertisementRecordSection>;
}

function AdvertisementDetail({ identifier, ...props }: Permissions & { identifier: string }) {
  const { t } = useAdmin(); const text = t.advertisement.records;
  const deleteButton = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const client = useQueryClient();
  const detail = useQuery({ queryKey: ["advertisement-records", props.scope, "detail", identifier], queryFn: ({ signal }) => fetchAdvertisement(identifier, { signal }), ...queryOptions });
  const item = detail.isSuccess ? detail.data : undefined;
  const isUnpublished = item?.status === "unpublished";
  const canEdit = isUnpublished && props.canUpdate;
  const canDelete = isUnpublished && props.canDelete;
  if (item && editing && canEdit) {
    return <AdvertisementFormEditor {...props} item={item} onSaved={updated => {
      client.setQueryData(["advertisement-records", props.scope, "detail", identifier], updated);
      void client.invalidateQueries({ queryKey: ["advertisement-records", props.scope, "list"] });
      setEditing(false);
    }} />;
  }

  let content: ReactNode;
  if (detail.isPending) {
    content = <p role="status">{text.loading}</p>;
  } else if (detail.isError) {
    content = (
      <div>
        <ErrorMessage status={advertisementErrorStatus(detail.error)} />
        <button type="button" className={button} disabled={detail.isFetching} onClick={() => { void detail.refetch(); }}>{t.advertisement.retry}</button>
      </div>
    );
  } else if (item) {
    content = (
      <div className="min-w-0 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stroke-subtle pb-4">
          <div className="min-w-0">
            <p className="text-sm text-text-muted">{text.targetWiki}</p>
            <h3 className="mt-1 wrap-anywhere text-lg font-semibold text-text-strong">{item.wikiName?.trim() || text.unknownWiki}</h3>
          </div>
          <AdvertisementStatus status={item.status} />
        </div>
        <div className={`grid min-w-0 items-start gap-5${props.canReadImages ? " lg:grid-cols-2" : ""}`}>
          <AdvertisementFacts item={item} />
          {props.canReadImages ? <AdvertisementPreviews item={item} /> : null}
        </div>
      </div>
    );
  }

  return (
    <AdvertisementRecordSection title={text.detail} backLabel={text.backToList} actions={
      <>
        {item && props.canCreate ? <Link className={backButton} href={`${root}/new?${new URLSearchParams({ duplicateFrom: identifier })}`}>{text.duplicate}</Link> : null}
        {canEdit ? <button type="button" className={`${primaryButton} border border-transparent`} onClick={() => setEditing(true)}>{text.edit}</button> : null}
        {canDelete ? <button type="button" ref={deleteButton} className={deleteActionButton} onClick={() => setDeleting(true)}>{text.delete}</button> : null}
      </>
    }>
      {content}
      {deleting && canDelete && item ? <AdvertisementDeleteDialog returnFocus={deleteButton} identifier={item.advertisementIdentifier} scope={props.scope} onClose={() => setDeleting(false)} /> : null}
    </AdvertisementRecordSection>
  );
}
const localDateTime = (value: string) => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const earliestStart = () => localDateTime(new Date(Math.ceil(Date.now() / 60_000) * 60_000).toISOString());
function AdvertisementFormEditor({ scope, canReadImages, item, initialValues, onSaved }: Permissions & { item?: Advertisement; initialValues?: Advertisement; onSaved?: (item: Advertisement) => void }) {
  const { t, locale, currentIdentity } = useAdmin(); const text = t.advertisement.records;
  const formId = useId();
  const router = useRouter(); const client = useQueryClient();
  const seed = item ?? initialValues;
  const [form, setForm] = useState<AdvertisementForm>(() => {
    if (!seed) return { wikiIdentifier: "", imageIdentifier: "", mobileImageIdentifier: "", destinationUrl: "", cpc: "", budget: "", startsAt: "", endsAt: "", autoRenew: false };
    const startsAt = localDateTime(seed.startsAt); const endsAt = localDateTime(seed.endsAt);
    const start = new Date(startsAt); const end = new Date(endsAt);
    const keepPeriod = !!item || (start >= new Date() && end > start && end <= advertisementEndLimit(start));
    return { wikiIdentifier: seed.wikiIdentifier, imageIdentifier: seed.imageIdentifier, mobileImageIdentifier: seed.mobileImageIdentifier, destinationUrl: seed.destinationUrl, cpc: (seed.cpc / 100).toFixed(2), budget: (seed.budget / 100).toFixed(2), startsAt: keepPeriod ? startsAt : "", endsAt: keepPeriod ? endsAt : "", autoRenew: seed.autoRenew };
  });
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<{ status: number; messages?: string[] } | null>(null);
  const [minStart, setMinStart] = useState(earliestStart);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => { pending.current?.abort(); }, []);
  const session = useAuthStore.getState().sessionVersion;
  const stillCurrent = () => { const auth = useAuthStore.getState(); return auth.identity && getAdminAccountScope(auth.identity) === getAdminAccountScope(currentIdentity) && auth.sessionVersion === session; };
  const images = useInfiniteQuery({ queryKey: ["advertisement-records", scope, "image-picker"], initialPageParam: null as string | null, queryFn: ({ pageParam, signal }) => fetchAdvertisementImages({ cursor: pageParam, signal }), getNextPageParam: page => page.nextCursor, enabled: canReadImages, ...queryOptions });
  const imageDenied = images.isError && [401,403].includes(advertisementErrorStatus(images.error));
  const status = failure?.status;
  const saveDenied = status === 401 || status === 403;
  const unchangedStart = !!item && form.startsAt === localDateTime(item.startsAt);
  const unchangedEnd = !!item && form.endsAt === localDateTime(item.endsAt);
  const keepsLegacyPeriod = unchangedStart && unchangedEnd && form.startsAt === form.endsAt;
  const startsAt = new Date(form.startsAt);
  const hasStart = Number.isFinite(startsAt.getTime());
  const minEnd = hasStart && !keepsLegacyPeriod ? localDateTime(new Date(startsAt.getTime() + 60_000).toISOString()) : undefined;
  const maxEnd = hasStart ? localDateTime(advertisementEndLimit(startsAt).toISOString()) : undefined;
  const change = (key: keyof AdvertisementForm, value: string | boolean) => setForm(previous => ({ ...previous, [key]: value }));
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (pending.current || saveDenied || !stillCurrent()) return;
    const now = new Date();
    const values = item && unchangedStart && (startsAt < now || keepsLegacyPeriod) ? {
      ...form,
      startsAt: item.startsAt,
      endsAt: unchangedEnd ? item.endsAt : form.endsAt,
    } : form;
    const parsed = parseAdvertisementForm(values);
    if (!parsed.success) {
      const messages = parsed.error.issues.map(issue => {
        const key = Object.hasOwn(text.validation, issue.message) ? issue.message : issue.path[0];
        return typeof key === "string" && Object.hasOwn(text.validation, key) ? text.validation[key as keyof typeof text.validation] : text.invalid;
      });
      setFailure({ status: 422, messages: [...new Set(messages)] });
      return;
    }
    const payload = parsed.data;
    if (!unchangedStart && new Date(payload.startsAt) < now) {
      setFailure({ status: 422, messages: [text.validation.startInPast] });
      return;
    }
    const controller = new AbortController(); pending.current = controller; setSaving(true); setFailure(null);
    if (item) {
      const result = await updateAdvertisement(item.advertisementIdentifier, payload, { signal: controller.signal });
      if (controller.signal.aborted || !stillCurrent()) return;
      pending.current = null; setSaving(false);
      if (!result.ok) { setFailure(result); return; }
      onSaved?.({ ...item, ...result.advertisement });
      return;
    }
    const result = await createAdvertisement(payload, { signal: controller.signal });
    if (controller.signal.aborted || !stillCurrent()) return;
    pending.current = null; setSaving(false);
    if (!result.ok) { setFailure(result); return; }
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
  const submitButton = (
    <button
      type="submit"
      form={formId}
      className={`${primaryButton} border border-transparent disabled:cursor-not-allowed disabled:opacity-60`}
      disabled={saving || saveDenied || (!seed && (!canReadImages || imageDenied)) || !form.imageIdentifier || !form.mobileImageIdentifier || !form.wikiIdentifier}
    >
      {item ? (saving ? text.saving : text.save) : (saving ? text.creatingDraft : text.createDraft)}
    </button>
  );
  const formContent = (
    <form id={formId} onSubmit={submit} className="min-w-0 space-y-5"><fieldset disabled={saving || saveDenied} className="min-w-0 space-y-5">
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <WikiSearchSelect
            label={text.targetWiki}
            labelClassName="text-base"
            mode="wiki"
            disabled={!!item || saving || saveDenied}
            initialSelection={seed ? {
              wikiIdentifier: seed.wikiIdentifier,
              name: seed.wikiName?.trim() || text.unknownWiki,
            } : undefined}
            onSelectionChange={item ? undefined : (identifier) => change("wikiIdentifier", identifier ?? "")}
          />
        </div>
        {inputs.map(([key, label, type, inputMode]) => (
          <label key={key} className="min-w-0 space-y-2">
            <span>{label}</span>
            <input
              required
              type={type}
              step={type === "datetime-local" ? 60 : undefined}
              min={key === "endsAt" ? minEnd : key === "startsAt" && !unchangedStart ? minStart : undefined}
              max={key === "endsAt" ? maxEnd : undefined}
              disabled={key === "endsAt" && !hasStart}
              className={field}
              value={form[key]}
              inputMode={inputMode}
              placeholder={inputMode === "decimal" ? text.amountPlaceholder : undefined}
              onFocus={key === "startsAt" ? () => setMinStart(earliestStart()) : undefined}
              onChange={event => {
                const value = event.currentTarget.value;
                change(key, type === "datetime-local" ? value.replace(/(:\d{2}):\d{2}(?:\.\d+)?$/, "$1") : value);
              }}
            />
          </label>
        ))}
      </div>
      <fieldset className="min-w-0 space-y-3"><legend>{text.image}</legend>
        {initialValues && canReadImages ? <AdvertisementPreviews item={{ ...initialValues, imageIdentifier: form.imageIdentifier, mobileImageIdentifier: form.mobileImageIdentifier }} /> : null}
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
                            required={!form[key]}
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
    </fieldset>
    </form>
  );
  const fallbackMessage = status === 422 ? text.invalid : saveDenied ? (item ? text.mutationForbidden : text.createForbidden) : status === 409 ? text.conflict : status === 404 ? text.missing : text.saveFailed;
  const messages = failure?.messages ?? [fallbackMessage];
  return (
    <AdvertisementRecordSection title={item ? text.editTitle : text.createTitle} backLabel={item ? text.backToList : text.back} actions={submitButton}>
      {failure ? <div role="alert" className="text-status-danger">
        {messages.length === 1 ? <p>{messages[0]}</p> : (
          <ul className="list-disc space-y-1 pl-5">
            {messages.map(message => <li key={message}>{message}</li>)}
          </ul>
        )}
      </div> : null}
      {initialValues && !form.startsAt ? <p role="status">{text.duplicatePeriodReset}</p> : null}
      {formContent}
    </AdvertisementRecordSection>
  );
}
