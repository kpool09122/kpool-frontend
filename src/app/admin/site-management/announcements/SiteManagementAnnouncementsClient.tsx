"use client";
import { useScopedMutation } from "../../useScopedMutation";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { AccountSettingsPanel, AccountStatusMessage } from "@/components/Account";
import {
  announcementRequest,
  announcementSchemas as schemas,
  type AnnouncementInput,
  type DraftAnnouncement,
} from "@/gateways/site-management/announcements";
import { canUseAnnouncements } from "@/gateways/site-management/siteManagementPolicy";
import { useAuthStore } from "@/gateways/auth/authStore";
import { dictionaries } from "@/i18n/dictionaries";
import { useAdmin } from "../../AdminProvider";
import { adminQueryKeys } from "../../queryKeys";
import {
  AnnouncementEditor,
  type AnnouncementAction,
} from "./AnnouncementEditor";
const statusOf = (error: unknown) =>
  error && typeof error === "object" && "status" in error ? error.status : null;

export function SiteManagementAnnouncementsClient() {
  const { currentIdentity: identity } = useAdmin();
  const version = useAuthStore((state) => state.sessionVersion);
  const scope = JSON.stringify([
    identity.accountIdentifier,
    identity.identityIdentifier,
    identity.siteManagementPrincipalIdentifier,
    identity.delegationIdentifier,
    identity.siteManagementPolicies,
    version,
  ]);
  return <ScopedAnnouncements key={scope} scope={scope} />;
}
function ScopedAnnouncements({ scope }: { scope: string }) {
  const { currentIdentity: identity, locale, refreshIdentity } = useAdmin();
  const t = dictionaries[locale].announcements;
  const router = useRouter();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{
    draft: DraftAnnouncement | null;
    revision: number;
  } | null>(null);
  const [denied, setDenied] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const allowed = (
    action:
      | "view-draft"
      | "create"
      | "update"
      | "translate"
      | "publish"
      | "delete",
  ) => !denied && canUseAnnouncements(identity, action);
  const key = adminQueryKeys.siteManagement.announcements(scope);
  const query = useQuery({
    queryKey: [...key, page],
    queryFn: ({ signal }) =>
      announcementRequest(
        `draft-announcements?page=${page}`,
        schemas.ListDraftAnnouncementsPage,
      ).catch((failure: unknown) => {
        const status = statusOf(failure);
        if (!signal.aborted && (status === 401 || status === 403)) {
          void refreshIdentity({ preserveOnNull: true });
          if (status === 401) router.replace("/login?returnTo=%2Fadmin%2Fsite-management%2Fannouncements");
        }
        return Promise.reject(failure);
      }),
    enabled: allowed("view-draft"),
    retry: false,
  });
  const accessError = statusOf(query.error);
  const handleError = (failure: unknown) => {
    setError(statusOf(failure) === 404 ? t.notFound : t.failed);
    if (statusOf(failure) === 401 || statusOf(failure) === 403) {
      setDenied(true);
      setEditor(null);
      client.removeQueries({ queryKey: key });
      void refreshIdentity({ preserveOnNull: true });
      if (statusOf(failure) === 401)
        router.replace(
          "/login?returnTo=%2Fadmin%2Fsite-management%2Fannouncements",
        );
    }
  };
  type Command =
    | { action: "open"; id: string }
    | { action: AnnouncementAction; inputs: AnnouncementInput[] };

  const { run, isPending: busy } = useScopedMutation(async (signal, command: Command) => {
    setError(null);
    setMessage(null);
    if (command.action === "open") {
      const draft = await announcementRequest(
        `draft-announcements/${command.id}`,
        schemas.DraftAnnouncement,
      );
      if (!signal.aborted) setEditor({ draft, revision: 0 });
      return;
    }
    if (!editor) return;
    const { draft, revision } = editor;
    const path = draft ? `draft-announcements/${draft.announcementIdentifier}` : "draft-announcements";
    if (command.action === "save") {
      let saved = draft;
      for (const input of command.inputs) {
        saved = await announcementRequest(path, schemas.DraftAnnouncement, draft ? "PUT" : "POST", input);
        if (signal.aborted) return;
      }
      if (saved) {
        setEditor({ draft: saved, revision: revision + 1 });
        setMessage(t.saved);
      }
    } else if (draft && command.action === "translate") {
      const result = await announcementRequest(
        `${path}/translate`,
        schemas.TranslateAnnouncementResponse,
        "POST",
      );
      if (signal.aborted) return;
      setEditor({ draft: result.announcements[0], revision: revision + 1 });
      setMessage(t.translated);
    } else if (draft) {
      if (command.action === "delete") {
        await announcementRequest(path, schemas.DeleteAnnouncementResponse, "DELETE");
      } else {
        await announcementRequest(`${path}/publish`, schemas.PublishAnnouncementResponse, "POST");
      }
      if (signal.aborted) return;
      setEditor(null);
      setMessage(command.action === "delete" ? t.deleted : t.published);
      setPage(1);
    }
    await client.invalidateQueries({ queryKey: key });
  }, handleError);
  const act = (action: AnnouncementAction, inputs: AnnouncementInput[] = []) => {
    if (!editor || !allowed(action === "save" ? (editor.draft ? "update" : "create") : action)) return;
    run({ action, inputs });
  };
  if (!allowed("view-draft") || accessError === 401 || accessError === 403)
    return (
      <AccountStatusMessage variant="error">{t.denied}</AccountStatusMessage>
    );
  const feedback = (
    <div className="min-h-14 space-y-2">
      {error ? (
        <AccountStatusMessage variant="error">{error}</AccountStatusMessage>
      ) : null}
      {message ? (
        <AccountStatusMessage variant="success">{message}</AccountStatusMessage>
      ) : null}
    </div>
  );
  return (
    <AccountSettingsPanel
      title={t.management}
      action={
        !editor && allowed("create") ? (
          <button
            className="rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={busy}
            type="button"
            onClick={() => {
              setEditor({ draft: null, revision: 0 });
              setMessage(null);
            }}
          >
            {t.create}
          </button>
        ) : null
      }
    >
      <div className="mt-5 space-y-4">
        {editor ? (
          <AnnouncementEditor
            key={`${editor.draft?.announcementIdentifier ?? "new"}:${editor.revision}`}
            draft={editor.draft}
            locale={locale}
            allowed={allowed}
            busy={busy}
            feedback={feedback}
            onAction={act}
            onClose={() => {
              setEditor(null);
              setMessage(null);
              setError(null);
            }}
            t={t}
          />
        ) : (
          <>
            {query.isPending || busy ? (
              <p role="status" className="text-sm text-text-muted">{t.loading}</p>
            ) : null}
            {query.isError ? (
              <AccountStatusMessage
                variant="error"
                action={
                  <button
                    className="mt-2 underline underline-offset-4"
                    type="button"
                    onClick={() => void query.refetch()}
                  >
                    {t.retry}
                  </button>
                }
              >
                {t.failed}
              </AccountStatusMessage>
            ) : null}
            {!query.isError && query.data ? (
              <>
                <ul className="divide-y divide-stroke-subtle">
                  {query.data.announcements.map((draft) => (
                    <li key={draft.announcementIdentifier} className="space-y-2 py-4">
                      <button
                        disabled={busy}
                        className="text-start font-semibold text-text-strong underline underline-offset-4 break-words disabled:opacity-60"
                        onClick={() => run({ action: "open", id: draft.announcementIdentifier })}
                      >
                        {draft.contents[locale]?.title ??
                          draft.contents[draft.sourceLanguage]?.title}
                      </button>
                    </li>
                  ))}
                </ul>
                {query.data.announcements.length === 0 ? (
                  <AccountStatusMessage variant="empty">{t.draftEmpty}</AccountStatusMessage>
                ) : null}
                <nav
                  aria-label={t.management}
                  className="flex flex-wrap items-center justify-end gap-4 border-t border-stroke-subtle pt-4 text-sm [&_button]:rounded-lg [&_button]:border [&_button]:border-stroke-subtle [&_button]:px-4 [&_button]:py-2 [&_button]:font-semibold [&_button]:transition [&_button:hover]:bg-surface-base [&_button:disabled]:cursor-not-allowed [&_button:disabled]:opacity-40"
                >
                  <button
                    disabled={busy || query.isFetching || page <= 1}
                    onClick={() => setPage(page - 1)}
                  >
                    {t.previous}
                  </button>
                  <span>
                    {page} / {query.data.last_page}
                  </span>
                  <button
                    disabled={
                      busy || query.isFetching || page >= query.data.last_page
                    }
                    onClick={() => setPage(page + 1)}
                  >
                    {t.next}
                  </button>
                </nav>
              </>
            ) : null}
            {feedback}
          </>
        )}
      </div>
    </AccountSettingsPanel>
  );
}
