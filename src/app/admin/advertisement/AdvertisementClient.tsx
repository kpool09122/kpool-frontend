"use client";

import { usePathname } from "next/navigation";
import { AdminSectionTabs } from "../AdminSectionTabs";
import { adminQueryKeys } from "../queryKeys";
import { usePrincipalAccess } from "../principal-groups/usePrincipalAccess";
import { usePrincipalGroupEditor } from "../principal-groups/usePrincipalGroupEditor";
import { AdvertisementImagesPanel } from "./AdvertisementImagesPanel";
import { AdvertisementGroupPanel } from "./AdvertisementGroupPanel";
import { useEffect, useRef, useState } from "react";
import { useAuthStore } from "@/gateways/auth/authStore";
import { canUseAdvertisement } from "@/gateways/advertisement/advertisementEligibility";
import { activateAdvertisement, canManageAdvertisement, hasAdvertisementPermission, fetchAdvertisementGroups, saveAdvertisementGroups } from "@/gateways/advertisement/advertisementPrincipal";
import { useAdmin } from "../AdminProvider";
import { getAdminAccountScope } from "../accountScope";
import { useAdvertisementPrincipal } from "./useAdvertisementPrincipal";
import { canShowAdvertisementPrincipalGroupManagement } from "../principalGroupVisibility";

export function AdvertisementClient() {
  const { currentIdentity, refreshIdentity, t } = useAdmin();
  const auth = useAuthStore();
  const needsIdentity = auth.status === "loading" && auth.sessionVersion === 0 && !auth.identity;
  useEffect(() => { if (needsIdentity) void refreshIdentity(); }, [needsIdentity, refreshIdentity]);
  const identity = auth.identity;
  if (!identity || getAdminAccountScope(identity) !== getAdminAccountScope(currentIdentity)) return <p role="status">{t.advertisement.loading}</p>;
  if (!canUseAdvertisement(identity)) return <p role="alert">{t.advertisement.ineligible}</p>;
  const scope = JSON.stringify([getAdminAccountScope(identity), auth.sessionVersion]);
  return <AdvertisementWorkspace key={scope} scope={scope} />;
}

function AdvertisementWorkspace({ scope }: { scope: string }) {
  const pathname = usePathname();
  const access = usePrincipalAccess("advertisement");
  const { currentIdentity, t: admin } = useAdmin();
  const { sessionVersion } = useAuthStore();
  const t = admin.advertisement;
  const principal = useAdvertisementPrincipal(currentIdentity, sessionVersion);
  const [activating, setActivating] = useState(false);
  const [activationError, setActivationError] = useState<"forbidden" | "error" | null>(null);
  const operation = useRef({ mounted: false, busy: false });
  useEffect(() => {
    const token = { mounted: true, busy: false }; operation.current = token;
    return () => { token.mounted = false; };
  }, []);
  const state = principal.data;
  const accountIdentifier = access.accountIdentifier ?? "";
  const showPrincipalGroups = state?.status === "available"
    && canShowAdvertisementPrincipalGroupManagement(state.principal, accountIdentifier);
  const showImages = state?.status === "available" && hasAdvertisementPermission(state.principal, accountIdentifier, "image_read", "image");
  const imagesPath = "/admin/advertisement/images";
  const groupsPath = "/admin/advertisement/principal-groups";
  const tabs = [
    ...(showImages ? [{ id: "images", label: t.images.tab, href: imagesPath }] : []),
    ...(showPrincipalGroups ? [{ id: "principalGroups", label: admin.wikiPrincipalGroupManagementTab, href: groupsPath }] : []),
  ];
  const isGroupsPath = pathname === groupsPath;
  const activeTab = pathname === imagesPath ? "images" : (tabs.find(tab => tab.href === pathname) ?? tabs[0])?.id;
  const showImagePanel = activeTab === "images";
  const editor = usePrincipalGroupEditor({
    scope,
    queryKey: adminQueryKeys.advertisement.groups(access.accountIdentifier, access.actorIdentifier, access.sessionVersion),
    enabled: showPrincipalGroups && !showImagePanel,
    fetchList: () => fetchAdvertisementGroups({ fallback: t.loadFailed }),
    saveList: payload => saveAdvertisementGroups(payload, t.saveFailed),
    refreshAccess: access.refreshAccess,
    t: { ...admin.principalStatus, loadFailed: t.loadFailed, saveFailed: t.saveFailed, saved: t.saved },
  });
  const activate = async () => {
    const token = operation.current;
    if (!token.mounted || token.busy || state?.status !== "missing") return;
    token.busy = true; setActivating(true); setActivationError(null);
    const result = await activateAdvertisement();
    if (!token.mounted) return;
    if (result.ok || result.status === 409) await principal.refetch();
    else setActivationError(result.status === 403 ? "forbidden" : "error");
    if (!token.mounted) return;
    token.busy = false; setActivating(false);
  };
  const retry = <button type="button" className="mt-5 rounded-lg border border-stroke-subtle px-5 py-2.5 disabled:opacity-60" disabled={principal.isFetching} onClick={() => { setActivationError(null); void principal.refetch(); }}>{t.retry}</button>;
  if (principal.isPending) return <p role="status">{t.loading}</p>;
  if (principal.isError || state?.status === "error" || activationError === "forbidden") return <section role="alert" className="rounded-lg border border-stroke-subtle bg-surface-raised p-6 shadow-soft">
    <p>{activationError === "forbidden" || (state?.status === "error" && state.httpStatus === 403) ? t.forbidden : t.error}</p>{retry}
  </section>;
  if (state?.status === "missing") return <section aria-label={admin.advertisementMenu} className="rounded-lg border border-stroke-subtle bg-surface-raised p-6 shadow-soft">
    <h2 className="text-xl font-semibold">{t.title}</h2>
    <p className="mt-3 text-sm leading-7 text-text-muted">{t.description}</p>
    {activationError ? <p role="alert" className="mt-4">{t.activationFailed}</p> : null}
    <button type="button" className="mt-5 rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-on-primary disabled:cursor-not-allowed disabled:opacity-60" disabled={activating || principal.isFetching} onClick={activate}>{activating ? t.activating : t.activate}</button>
  </section>;
  if (state?.status !== "available") return null;
  return <section aria-label={admin.advertisementMenu} className="min-w-0 space-y-5">
    {tabs.length > 0 ? <AdminSectionTabs label={admin.advertisementMenu} activeTab={activeTab} tabs={tabs} /> : null}
    {!showPrincipalGroups && editor.state.success ? <p role="status">{editor.state.success}</p> : null}
    {showImagePanel ? (showImages ? <AdvertisementImagesPanel key={`${scope}:${hasAdvertisementPermission(state.principal, accountIdentifier, "image_upload", "image")}:${hasAdvertisementPermission(state.principal, accountIdentifier, "image_delete", "image")}`} scope={scope} canDelete={hasAdvertisementPermission(state.principal, accountIdentifier, "image_delete", "image")} canUpload={hasAdvertisementPermission(state.principal, accountIdentifier, "image_upload", "image")} /> : <p role="alert">{t.images.forbidden}</p>) : showPrincipalGroups ? <AdvertisementGroupPanel editor={editor} t={admin} /> : <div className="rounded-lg border border-stroke-subtle bg-surface-raised p-6 shadow-soft">
      <p role={state.principal.status === "active" ? "status" : "alert"}>{state.principal.status === "active" ? t.active : t.stopped}</p>
      <p className="mt-3 text-sm leading-7 text-text-muted">{isGroupsPath && state.principal.status === "active" && !canManageAdvertisement(state.principal, accountIdentifier) ? t.noPermission : t.description}</p>
    </div>}
  </section>;
}
