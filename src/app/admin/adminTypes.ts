import type { AccountSummary } from "@/gateways/account/accountApi";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import type { WikiPrincipalState } from "@/gateways/wiki/wikiPrincipal";
import type { Locale } from "../../i18n/locales";
import type { DraftImageListState } from "./useAdminDraftImageReview";
import type { DraftWikiListState, AdminDraftWikiActionTab } from "./useAdminDraftWikis";
import type { ImageDeletionRequestListState } from "./useAdminImageDeletionRequestReview";

export type AdminSettingsTab = "profileSettings" | "languageSettings" | "securitySettings" | "externalConnectionsSettings" | "otherSettings";
export type AdminAccountSettingsTab = "accountSnapshot" | "accountSnapshotChangeRequests" | "accountProfile" | "accountInvitations" | "accountDocuments" | "accountNotifications" | "accountCategoryChange" | "accountAffiliations" | "accountDelegations" | "principalGroupManagement" | "unapprovedAccountCategoryChangeRequests";
export type AdminSection = "advertisement" | "monetization" | "analyze" | "wiki" | "siteManagement" | "accountSettings" | "settings";
export type AdminWikiTab = AdminDraftWikiActionTab | "watchRequests" | "playlists" | "draftImages" | "managedImages" | "imageDeletionRequests" | "officialCertificationRequest" | "officialCertificationReview" | "principalGroupManagement";

export type AdminRouteContext = {
  accountScope: string;
  initialDraftImages: DraftImageListState;
  initialDraftWikis: Record<AdminDraftWikiActionTab, DraftWikiListState>;
  initialIdentity: AuthenticatedIdentitySummary;
  initialImageDeletionRequests: ImageDeletionRequestListState;
  initialPrincipalState: WikiPrincipalState;
  principalStateUpdatedAt?: number;
};

export type AdminRouteData = Omit<AdminRouteContext, "initialIdentity">;

export type AdminAccountSettingsState = {
  account: AccountSummary | null;
  accountName: string;
  address: {
    administrativeAreaCode: string;
    addressLine1: string;
    addressLine2: string;
    countryCode: string;
    locality: string;
    postalCode: string;
  };
  error: string | null;
  isLoading: boolean;
  isSaving: boolean;
  phone: string;
  success: string | null;
};

export type AdminAccountInvitationState = {
  emailInput: string;
  emails: string[];
  error: string | null;
  isSending: boolean;
  success: string | null;
};

export type AdminIdentitySettingsState = {
  error: string | null;
  imagePreview: string | null;
  imageReadError: string | null;
  imageCropState: { file: File; sourceDataUrl: string } | null;
  identityName: string;
  isSaving: boolean;
  language: Locale;
  profileImageMarkedForDeletion: boolean;
  profileImageBase64: string | null;
  syncError: string | null;
  success: string | null;
};

export const adminSectionRoutes: Record<AdminSection, string> = {
  advertisement: "/admin/advertisement",
  monetization: "/admin/monetization",
  accountSettings: "/admin/account/profile",
  settings: "/admin/user/profile",
  siteManagement: "/admin/site-management/contacts",
  analyze: "/admin/analyze",
  wiki: "/admin/wiki/editing",
};

export const adminWikiTabRoutes: Record<AdminWikiTab, string> = {
  watchRequests: "/admin/wiki/watch-requests",
  playlists: "/admin/wiki/playlists",
  editingWikis: "/admin/wiki/editing",
  submittedWikis: "/admin/wiki/submitted",
  unapprovedWikis: "/admin/wiki/unapproved",
  approvedWikis: "/admin/wiki/approved",
  untranslatedWikis: "/admin/wiki/untranslated",
  draftImages: "/admin/wiki/draft-images",
  managedImages: "/admin/wiki/managed-images",
  imageDeletionRequests: "/admin/wiki/image-deletion-requests",
  officialCertificationRequest: "/admin/wiki/official-certification",
  officialCertificationReview: "/admin/wiki/official-certification/review",
  principalGroupManagement: "/admin/wiki/principal-groups",
};

export const adminAccountTabRoutes: Record<AdminAccountSettingsTab, string> = {
  accountSnapshot: "/admin/account/snapshot",
  accountSnapshotChangeRequests: "/admin/account/snapshot-change-requests",
  accountDocuments: "/admin/account/documents",
  accountNotifications: "/admin/account/notification-settings",
  accountInvitations: "/admin/account/invitations",
  accountCategoryChange: "/admin/account/category-change",
  accountAffiliations: "/admin/account/affiliations",
  accountDelegations: "/admin/account/delegations",
  accountProfile: "/admin/account/profile",
  principalGroupManagement: "/admin/account/principal-groups",
  unapprovedAccountCategoryChangeRequests: "/admin/account/category-change-requests",
};

export const adminSettingsTabRoutes: Record<AdminSettingsTab, string> = {
  languageSettings: "/admin/user/language",
  profileSettings: "/admin/user/profile",
  securitySettings: "/admin/user/security",
  externalConnectionsSettings: "/admin/user/external-connections",
  otherSettings: "/admin/user/other",
};
