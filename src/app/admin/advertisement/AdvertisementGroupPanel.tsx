"use client";

import type { AdvertisementGroup, AdvertisementMember } from "@/gateways/advertisement/advertisementPrincipal";
import type { useI18n } from "@/i18n/I18nProvider";
import { PrincipalGroupManagementPanel, getPrincipalGroupPanelText } from "../principal-groups/PrincipalGroupManagementPanel";
import type { usePrincipalGroupEditor } from "../principal-groups/usePrincipalGroupEditor";

type Text = ReturnType<typeof useI18n>["dictionary"]["admin"];
export function AdvertisementGroupPanel({ editor, t }: {
  editor: ReturnType<typeof usePrincipalGroupEditor<AdvertisementGroup, AdvertisementMember>>;
  t: Text;
}) {
  const labels = t.advertisement;
  return <PrincipalGroupManagementPanel
    canManage
    principalGroups={{
      ...editor.actions,
      hasUnsavedChanges: editor.state.hasUnsavedChanges,
      isBusy: !editor.state.canManage,
      state: { ...editor.state, error: editor.state.saveError ?? editor.state.loadError },
    }}
    t={{
      ...getPrincipalGroupPanelText(t),
      loading: labels.loading,
      readOnly: labels.noPermission,
      noUsers: labels.empty,
      userListLabel: labels.members,
    }}
  />;
}
