"use client";
import { useScopedMutation } from "../useScopedMutation";
import { useAdminAuth } from "../useAdminAuth";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/gateways/auth/authStore";
import {
  canViewAnalysis,
  enableAnalyze,
  getAnalyzePrincipal,
} from "@/gateways/analyze/analyzePrincipal";
import { useAdmin } from "../AdminProvider";
import { getAdminAccountScope } from "../accountScope";
import { AnalyzeTabs } from "./AnalyzeTabs";

const statusErrorClassName =
  "rounded-lg border border-status-danger bg-status-danger/10 p-3 text-sm font-semibold text-status-danger";

export function AnalyzeClient({ initialCountry = null }: { initialCountry?: string | null }) {
  const { currentIdentity, t } = useAdmin();
  const auth = useAdminAuth();
  const scope = getAdminAccountScope(currentIdentity);
  if (
    auth.status === "guest" ||
    !auth.identity ||
    getAdminAccountScope(auth.identity) !== scope
  )
    return <p role="status">{t.analyze.loading}</p>;
  return (
    <AnalyzeWorkspace
      key={`${auth.sessionVersion}:${scope}`}
      scope={scope}
      version={auth.sessionVersion}
      initialCountry={initialCountry}
    />
  );
}

function AnalyzeWorkspace({
  scope,
  version,
  initialCountry,
}: {
  scope: string;
  version: number;
  initialCountry: string | null;
}) {
  const {
    refreshIdentity,
    t: { analyze: t },
  } = useAdmin();
  const key = ["admin", "analyze", "principal", scope, version];
  const principal = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => getAnalyzePrincipal(signal),
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: true,
  });
  const isCurrent = () => {
    const auth = useAuthStore.getState();
    return (
      auth.status !== "guest" &&
      auth.sessionVersion === version &&
      !!auth.identity &&
      getAdminAccountScope(auth.identity) === scope
    );
  };
  const activation = useScopedMutation(async signal => {
    const result = await enableAnalyze();
    if (signal.aborted || !isCurrent()) return;
    if (result.status === "error") {
      return result.httpStatus === 401 || result.httpStatus === 403 ? "forbidden" : "error";
    }
    // Duplicate enrollment still requires an authoritative permission check.
    const identity = await refreshIdentity({ preserveOnNull: true });
    if (signal.aborted || !isCurrent()) return;
    const latest = await principal.refetch();
    if (!identity || latest.data?.status === "error" || latest.data?.status === "missing") {
      return "refreshError";
    }
    if (result.status === "duplicate") return "duplicate";
  });
  const busy = activation.isPending;
  const feedback = activation.isError ? "error" : activation.data;
  const state = principal.data;
  const forbidden =
    feedback === "forbidden" ||
    (state?.status === "error" &&
      (state.httpStatus === 401 || state.httpStatus === 403));
  const stopped =
    state?.status === "available" && state.principal.status !== "active";
  const denied =
    state?.status === "available" &&
    !stopped &&
    !canViewAnalysis(state.principal);
  const error =
    feedback === "error" ||
    feedback === "refreshError" ||
    state?.status === "error";
  return (
    <section
      aria-label={t.title}
      className="space-y-4"
      aria-busy={busy || principal.isFetching}
    >
      {!state || principal.isPending ? <p role="status">{t.loading}</p> : null}
      {feedback === "duplicate" ? <p role="status">{t.duplicate}</p> : null}
      {forbidden || stopped || denied ? (
        <p role="alert" className={statusErrorClassName}>
          {stopped
            ? state?.status === "available" &&
              state.principal.status === "forced_stop"
              ? t.forcedStop
              : t.suspended
            : t.forbidden}
        </p>
      ) : error ? (
        <p role="alert" className={statusErrorClassName}>
          {feedback === "refreshError" ? t.refreshError : t.error}
        </p>
      ) : null}
      {state?.status === "missing" &&
      !forbidden &&
      feedback !== "refreshError" ? (
        <button
          type="button"
          disabled={busy || principal.isFetching}
          onClick={() => activation.run()}
          className="rounded-lg bg-brand-primary px-4 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? t.enabling : t.enable}
        </button>
      ) : null}
      {state?.status === "available" &&
      !stopped &&
      !denied &&
      !forbidden &&
      !error &&
      !busy ? (
        <AnalyzeTabs scope={scope} version={version} initialCountry={initialCountry} />
      ) : null}
    </section>
  );
}
