import { canUseAdvertisement } from "@/gateways/advertisement/advertisementEligibility";
import { hasAdvertisementPermission, type AdvertisementState } from "@/gateways/advertisement/advertisementPrincipal";
import { getAccountIdentifierFromIdentity } from "@/gateways/account/accountIdentity";
import { hasAccountPolicy } from "@/gateways/account/accountPolicy";
import { isAccountActive, type AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import { canAccessSiteManagement } from "@/gateways/site-management/siteManagementPolicy";
import type { WikiPrincipalState } from "@/gateways/wiki/wikiPrincipal";
import { hasBankPermission } from "@/gateways/monetization/bankAccounts";
import { hasCardPermission } from "@/gateways/monetization/paymentCards";
import type { MonetizationState } from "@/gateways/monetization/monetizationPrincipal";
import { canShowAdvertisementPrincipalGroupManagement, canShowMonetizationPrincipalGroupManagement } from "./principalGroupVisibility";
import { adminSectionRoutes, type AdminSection } from "./adminTypes";

export type AdminNavigationItem = {
  section: AdminSection;
  href: string;
  labelKey: "advertisementMenu" | "monetizationMenu" | "analyzeMenu" | "wikiMenu" | "siteManagementMenu" | "accountSettingsMenu" | "settingsMenu";
};

/** The sidebar order also determines the default landing page. */
export function getAdminNavigation(
  identity: AuthenticatedIdentitySummary,
  principalState: WikiPrincipalState,
  { advertisementState, monetizationState }: {
    advertisementState?: AdvertisementState | null;
    monetizationState?: MonetizationState | null;
  } = {},
): AdminNavigationItem[] {
  const accountAvailable = isAccountActive(identity)
    && identity.accountPrincipalStatus !== "suspended"
    && identity.accountPrincipalStatus !== "forced_stop";
  const wikiStopped = principalState.status === "available" && principalState.principal.status !== "active";
  const accountIdentifier = getAccountIdentifierFromIdentity(identity) ?? "";
  // Server callers defer this decision until the client has loaded the access snapshot.
  const advertisementAvailable = advertisementState === undefined
    || advertisementState?.status === "missing"
    || (advertisementState?.status === "available"
      && (canShowAdvertisementPrincipalGroupManagement(advertisementState.principal, accountIdentifier)
        || hasAdvertisementPermission(advertisementState.principal, accountIdentifier, "image_read", "image")
        || hasAdvertisementPermission(advertisementState.principal, accountIdentifier, "advertisement_read", "advertisement")
        || hasAdvertisementPermission(advertisementState.principal, accountIdentifier, "advertisement_create", "advertisement")));
  const monetizationAvailable = monetizationState === undefined
    || monetizationState?.status === "missing"
    || (monetizationState?.status === "available"
      && (hasBankPermission(monetizationState.principal, accountIdentifier)
        || canShowMonetizationPrincipalGroupManagement(monetizationState.principal, accountIdentifier)
        || hasCardPermission(monetizationState.principal, accountIdentifier, "payment_method_read")));
  return [
    ...(accountAvailable && !wikiStopped ? [{ section: "wiki" as const, href: adminSectionRoutes.wiki, labelKey: "wikiMenu" as const }] : []),
    ...(accountAvailable ? [{ section: "analyze" as const, href: adminSectionRoutes.analyze, labelKey: "analyzeMenu" as const }] : []),
    ...(canAccessSiteManagement(identity) ? [{ section: "siteManagement" as const, href: adminSectionRoutes.siteManagement, labelKey: "siteManagementMenu" as const }] : []),
    ...(canUseAdvertisement(identity) && advertisementAvailable ? [{ section: "advertisement" as const, href: adminSectionRoutes.advertisement, labelKey: "advertisementMenu" as const }] : []),
    ...(accountAvailable && getAccountIdentifierFromIdentity(identity) && hasAccountPolicy(identity) ? [{ section: "accountSettings" as const, href: adminSectionRoutes.accountSettings, labelKey: "accountSettingsMenu" as const }] : []),
    ...(accountAvailable && monetizationAvailable ? [{ section: "monetization" as const, href: adminSectionRoutes.monetization, labelKey: "monetizationMenu" as const }] : []),
    { section: "settings", href: adminSectionRoutes.settings, labelKey: "settingsMenu" },
  ];
}

export function getAdminInitialRoute(identity: AuthenticatedIdentitySummary, principalState: WikiPrincipalState): string {
  return getAdminNavigation(identity, principalState)[0].href;
}

export function resolveAdminSection(pathname: string | null): AdminSection {
  if (pathname === "/admin/advertisement" || pathname?.startsWith("/admin/advertisement/")) return "advertisement";
  if (pathname === "/admin/monetization" || pathname?.startsWith("/admin/monetization/")) return "monetization";
  if (pathname === "/admin/analyze" || pathname?.startsWith("/admin/analyze/")) return "analyze";
  if (pathname?.startsWith("/admin/account")) return "accountSettings";
  if (pathname?.startsWith("/admin/user")) return "settings";
  if (pathname?.startsWith("/admin/site-management")) return "siteManagement";
  return "wiki";
}

/** Preserve return destinations unless they point to a hidden admin section. */
export function resolveAdminDestination(identity: AuthenticatedIdentitySummary, destination: string, principalState: WikiPrincipalState): string {
  const pathname = destination.split(/[?#]/, 1)[0];
  if (pathname !== "/admin" && !pathname.startsWith("/admin/")) return destination;
  if (pathname === "/admin") return destination === pathname ? getAdminInitialRoute(identity, principalState) : destination;
  return getAdminNavigation(identity, principalState).some((item) => item.section === resolveAdminSection(pathname))
    ? destination
    : getAdminInitialRoute(identity, principalState);
}
