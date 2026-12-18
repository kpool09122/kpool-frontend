import React from "react";
import { I18nProvider, dictionaries } from "@/i18n/I18nProvider";
import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminShellClient } from "./AdminShellClient";
import { getAdminAccountScope } from "./accountScope";
import { AdminRouteProvider } from "./AdminRouteProvider";
import { AdminProvider } from "./AdminProvider";
import { AccountPageClient } from "./account/AccountPageClient";
import { AccountDocumentsClient } from "./account/documents/AccountDocumentsClient";
import { AccountInvitationsClient } from "./account/invitations/AccountInvitationsClient";
import { AccountPrincipalGroupsClient } from "./account/principal-groups/AccountPrincipalGroupsClient";
import { AccountProfileClient } from "./account/profile/AccountProfileClient";
import { UserPageClient } from "./user/UserPageClient";
import { UserLanguageClient } from "./user/language/UserLanguageClient";
import { UserProfileClient } from "./user/profile/UserProfileClient";
import { UserSecurityClient } from "./user/security/UserSecurityClient";
import { WikiSectionClient } from "./wiki/WikiSectionClient";
import { ApprovedWikisClient } from "./wiki/approved/ApprovedWikisClient";
import { DraftImagesClient } from "./wiki/draft-images/DraftImagesClient";
import { EditingWikisClient } from "./wiki/editing/EditingWikisClient";
import { ImageDeletionRequestsClient } from "./wiki/image-deletion-requests/ImageDeletionRequestsClient";
import { SubmittedWikisClient } from "./wiki/submitted/SubmittedWikisClient";
import { UnapprovedWikisClient } from "./wiki/unapproved/UnapprovedWikisClient";
import { UntranslatedWikisClient } from "./wiki/untranslated/UntranslatedWikisClient";
import { useAuthStore } from "@/gateways/auth/authStore";
import { fetchCurrentAuthenticatedIdentity } from "@/gateways/identity/authIdentityBrowserApi";
import type {
  AdminDraftImageAdapter,
  AdminDraftWikiAdapter,
  AdminPrincipalAdapter,
} from "@/gateways/admin/adminAdapters";
import type {
  AdminAccountSettingsTab,
  AdminRouteContext,
  AdminSection,
  AdminSettingsTab,
  AdminWikiTab,
} from "./adminTypes";
import type { AdminDraftWikiActionTab } from "./useAdminDraftWikis";

vi.mock("@/gateways/account/accountSnapshotApi", async load => ({
  ...await load<typeof import("@/gateways/account/accountSnapshotApi")>(),
  fetchLatestSnapshotChange: vi.fn().mockResolvedValue({ request: null, changeRequiresApproval: false, hasChanges: true, categoryChangePending: false }),
  fetchCurrentAccountSnapshot: vi.fn().mockResolvedValue(null),
}));

const identityMocks = vi.hoisted(() => ({
  fetchCurrentAuthenticatedIdentity: vi.fn(),
}));
vi.mock("@/gateways/wiki/officialVideoInbox", () => ({
  fetchOfficialVideoWikis: vi.fn().mockResolvedValue({ wikis: [] }),
}));
vi.mock("@/gateways/monetization/monetizationPrincipal", async load => ({
  ...await load<typeof import("@/gateways/monetization/monetizationPrincipal")>(),
  getMonetizationPrincipal: vi.fn().mockResolvedValue({ status: "missing" }),
}));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({
  ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(),
  getAdvertisementPrincipal: vi.fn().mockResolvedValue({ status: "missing" }),
}));
const passkeyMocks = vi.hoisted(() => ({
  list: vi.fn(),
}));
const navigationMocks = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => { throw new Error(`redirect:${path}`); }),
  push: vi.fn(),
  replace: vi.fn(),
  usePathname: vi.fn(() => window.location.pathname),
}));

vi.mock("@/gateways/identity/authIdentityBrowserApi", () => ({
  fetchCurrentAuthenticatedIdentity: identityMocks.fetchCurrentAuthenticatedIdentity,
}));

vi.mock("@/gateways/identity/passkeyBrowserApi", () => ({
  passkeyBrowserApi: {
    list: passkeyMocks.list,
    createAdditionOptions: vi.fn(),
    createStepUpPasskeyOptions: vi.fn(),
    completeStepUpWithPasskey: vi.fn(),
    createStepUpSocialRedirect: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  redirect: navigationMocks.redirect,
  usePathname: navigationMocks.usePathname,
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({
    push: navigationMocks.push,
    replace: navigationMocks.replace,
  }),
}));

const identity = {
  identityIdentifier: "11111111-1111-1111-1111-111111111111",
  identityName: "member",
  email: "member@example.com",
  language: "ja",
  accountId: "22222222-2222-2222-2222-222222222222",
  accountPrincipalIdentifier: "33333333-3333-3333-3333-333333333333",
  accountPrincipalStatus: "active" as const,
  siteManagementPrincipalStatus: "active" as const,
  accountType: "corporation",
  account: { status: "active" },
  accountEffectivePolicies: [
    {
      policyIdentifier: "99999999-9999-9999-9999-999999999999",
      name: "ACCOUNT_ADMIN",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["account:update"],
          resourceTypes: ["ACCOUNT"],
        },
      ],
    },
  ],
};

const identityWithoutAccountPolicies = {
  ...identity,
  accountEffectivePolicies: [],
};

const identityWithAccountReadOnlyPolicy = {
  ...identity,
  accountEffectivePolicies: [
    {
      policyIdentifier: "99999999-9999-9999-9999-999999999998",
      name: "ACCOUNT_VIEWER",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["account:read"],
          resourceTypes: ["ACCOUNT"],
        },
      ],
    },
  ],
};

const identityWithAccountInvitePolicy = {
  ...identity,
  accountEffectivePolicies: [
    ...identity.accountEffectivePolicies,
    {
      policyIdentifier: "99999999-9999-9999-9999-999999999997",
      name: "ACCOUNT_INVITER",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["account:member:invite"],
          resourceTypes: ["ACCOUNT"],
        },
      ],
    },
  ],
};

const identityWithPrincipalGroupManagePolicy = {
  ...identity,
  accountIdentityCount: 2,
  accountEffectivePolicies: [
    ...identity.accountEffectivePolicies,
    {
      policyIdentifier: "99999999-9999-9999-9999-999999999996",
      name: "PRINCIPAL_GROUP_MANAGER",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["account:principal-group:manage"],
          resourceTypes: ["ACCOUNT"],
        },
      ],
    },
  ],
};

const individualIdentityWithAccountPolicy = {
  ...identity,
  accountType: "individual",
};

const principal = {
  principalIdentifier: "33333333-3333-3333-3333-333333333333",
  identityIdentifier: "11111111-1111-1111-1111-111111111111",
  accountPrincipalCount: 1,
  isDelegatedPrincipal: false,
  status: "active" as const,
  policies: [
    {
      policyIdentifier: "66666666-6666-6666-6666-666666666666",
      name: "IMAGE_REVIEW",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["APPROVE", "REJECT"],
          resourceTypes: ["IMAGE"],
          condition: null,
        },
      ],
    },
  ],
};

const wikiReviewPrincipal = {
  ...principal,
  policies: [
    ...principal.policies,
    {
      policyIdentifier: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      name: "GROUP_MANAGEMENT",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["APPROVE", "REJECT"],
          resourceTypes: ["GROUP"],
          condition: null,
        },
      ],
    },
  ],
};

const wikiPublishPrincipal = {
  ...principal,
  policies: [
    ...principal.policies,
    {
      policyIdentifier: "cccccccc-cccc-cccc-cccc-cccccccccccc",
      name: "GROUP_PUBLISH",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["PUBLISH"],
          resourceTypes: ["GROUP"],
          condition: null,
        },
      ],
    },
  ],
};

const wikiTranslatePrincipal = {
  ...principal,
  policies: [{
    policyIdentifier: "eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee",
    name: "GROUP_TRANSLATE",
    isSystemPolicy: true,
    statements: [{ effect: "allow", actions: ["TRANSLATE"], resourceTypes: ["GROUP"], condition: null }],
  }],
};
const wikiPublishAndTranslatePrincipal = {
  ...wikiPublishPrincipal,
  policies: [...wikiPublishPrincipal.policies, ...wikiTranslatePrincipal.policies],
};

const wikiAutoCreatePrincipal = {
  ...principal,
  policies: [
    ...principal.policies,
    {
      policyIdentifier: "dddddddd-dddd-dddd-dddd-dddddddddddd",
      name: "AGENCY_MANAGEMENT",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["AUTOMATIC_CREATE"],
          resourceTypes: ["AGENCY", "GROUP", "SONG"],
          condition: null,
        },
      ],
    },
  ],
};

const basicEditingPrincipal = {
  ...principal,
  policies: [
    {
      policyIdentifier: "77777777-7777-7777-7777-777777777777",
      name: "BASIC_EDITING",
      isSystemPolicy: true,
      statements: [
        {
          effect: "allow",
          actions: ["CREATE", "EDIT", "SUBMIT"],
          resourceTypes: ["WIKI"],
          condition: null,
        },
      ],
    },
  ],
};

const draftImage = {
  imageIdentifier: "44444444-4444-4444-4444-444444444444",
  publishedImageIdentifier: null,
  url: "https://images.example.test/review.png",
  resourceType: "group",
  translationSetIdentifier: "55555555-5555-5555-5555-555555555555",
  displayOrder: 1,
  sourceUrl: "https://source.example.test/review.png",
  sourceName: "k-pool archive",
  author: "Photo Author",
  license: "CC-BY-SA-4.0" as const,
  altText: "Review image",
  wiki: {
    names: {
      ja: "レビュー対象 Wiki",
      en: "Review Wiki",
    },
    slug: "review-wiki",
  },
  status: "under_review" as const,
  uploadedAt: "2026-05-09T00:00:00Z",
};

const imageDeletionRequest = {
  imageIdentifier: "77777777-7777-7777-7777-777777777777",
  url: "https://upload.wikimedia.org/wikipedia/commons/example/delete.png",
  resourceType: "group",
  translationSetIdentifier: "55555555-5555-5555-5555-555555555555",
  displayOrder: 2,
  sourceUrl: "https://source.example.test/delete.png",
  sourceName: "Deletion archive",
  altText: "Deletion image",
  isHidden: true,
  uploadedAt: "2026-05-10T00:00:00Z",
  name: "Deletion Requester",
  email: "requester@example.test",
  reason: "Rights concern",
};

const draftWiki = {
  wikiIdentifier: "88888888-8888-8888-8888-888888888888",
  publishedWikiIdentifier: null,
  translationSetIdentifier: "99999999-9999-9999-9999-999999999999",
  slug: "gr-review-wiki",
  language: "ja",
  resourceType: "group",
  themeColor: "#4c5cff",
  fontStyle: null,
  title: null,
  metaDescription: null,
  keywords: null,
  status: "pending" as const,
  rejectionReason: null,
  name: "編集中 Wiki",
  normalizedName: "editing-wiki",
  imageIdentifier: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
  imageUrl: "https://images.example.test/editing-wiki.webp",
  imageAltText: "編集中 Wiki profile",
  isHidden: false,
  editedAt: "2026-05-10T00:00:00Z",
  approvedAt: null,
  translatedAt: null,
  mergedAt: null,
};

const createAdapter = (
  overrides: Partial<AdminPrincipalAdapter> = {},
): AdminPrincipalAdapter => ({
  getCurrentPrincipal: vi.fn().mockResolvedValue({
    status: "available",
    principal,
  }),
  createPrincipal: vi.fn().mockResolvedValue({
    status: "available",
    principalIdentifier: principal.principalIdentifier,
    identityIdentifier: principal.identityIdentifier,
    accountPrincipalCount: 1,
    isDelegatedPrincipal: principal.isDelegatedPrincipal,
  }),
  ...overrides,
});

const createDraftImageAdapter = (
  overrides: Partial<AdminDraftImageAdapter> = {},
): AdminDraftImageAdapter => ({
  approveDraftImage: vi.fn().mockResolvedValue({
    imageIdentifier: draftImage.imageIdentifier,
    resourceType: "group",
    status: "approved",
  }),
  approveImageDeletionRequest: vi.fn().mockResolvedValue({
    imageIdentifier: imageDeletionRequest.imageIdentifier,
    isHidden: true,
  }),
  listDraftImages: vi.fn().mockResolvedValue({
    images: [draftImage],
    next_cursor: null,
    total: 1,
    per_page: 12,
  }),
  listImageDeletionRequests: vi.fn().mockResolvedValue({
    images: [imageDeletionRequest],
    current_page: 1,
    last_page: 1,
    total: 1,
    per_page: 12,
  }),
  rejectDraftImage: vi.fn().mockResolvedValue({
    imageIdentifier: draftImage.imageIdentifier,
    resourceType: "group",
    isHidden: false,
  }),
  rejectImageDeletionRequest: vi.fn().mockResolvedValue({
    imageIdentifier: imageDeletionRequest.imageIdentifier,
    rejectReason: "Reject",
    isHidden: false,
  }),
  ...overrides,
});

const createDraftWikiAdapter = (
  overrides: Partial<AdminDraftWikiAdapter> = {},
): AdminDraftWikiAdapter => ({
	  approveDraftWiki: vi.fn().mockResolvedValue({
	    language: "ja",
	    name: "未承認 Wiki",
    resourceType: "group",
    status: "approved",
  }),
  deleteDraftWiki: vi.fn().mockResolvedValue(undefined),
  listManagedDraftWikis: vi.fn().mockResolvedValue({
	    wikis: [draftWiki],
	    next_cursor: null,
    total: 1,
	    per_page: 12,
	  }),
  listMyDraftWikis: vi.fn().mockResolvedValue({
    wikis: [draftWiki],
    next_cursor: null,
    total: 1,
    per_page: 12,
  }),
	  listUntranslatedWikis: vi.fn().mockResolvedValue({
	    wikis: [{
	      wikiIdentifier: "aaaaaaaa-8888-8888-8888-888888888888",
	      translationSetIdentifier: "99999999-9999-9999-9999-999999999999",
	      slug: "gr-untranslated-wiki",
	      language: "ja",
	      resourceType: "group",
	      version: 3,
	      themeColor: "#4c5cff",
	      fontStyle: null,
	      title: null,
	      metaDescription: null,
	      keywords: null,
	      imageIdentifier: null,
	      imageUrl: null,
	      imageAltText: null,
	      name: "未翻訳 Wiki",
	      normalizedName: "untranslated-wiki",
	      publishedAt: "2026-05-10T00:00:00Z",
	      updatedAt: "2026-05-11T00:00:00Z",
	    }],
	    current_page: 1,
	    last_page: 1,
	    total: 1,
	    per_page: 12,
	  }),
  publishDraftWiki: vi.fn().mockResolvedValue({
    language: "ja",
    name: "承認済み Wiki",
    resourceType: "group",
    status: "approved",
  }),
	  rejectDraftWiki: vi.fn().mockResolvedValue({
	    language: "ja",
	    name: "未承認 Wiki",
	    resourceType: "group",
	    status: "rejected",
	  }),
	  translateDraftWiki: vi.fn().mockResolvedValue({
	    draftWikis: [],
	  }),
  withdrawDraftWiki: vi.fn().mockResolvedValue({
    language: "ja",
    name: "未承認 Wiki",
    resourceType: "group",
    status: "pending",
  }),
  ...overrides,
});

const emptyDraftWikiListState = {
  isInitialLoading: false,
  isLoadingMore: false,
  loadError: null,
  pageInfo: null,
  wikis: [],
};

const draftWikiListState = {
  isInitialLoading: false,
  isLoadingMore: false,
  loadError: null,
  pageInfo: {
    next_cursor: null,
    total: 1,
  },
  wikis: [draftWiki],
};

const emptyDraftWikiLists: Record<AdminDraftWikiActionTab, typeof emptyDraftWikiListState> = {
  approvedWikis: emptyDraftWikiListState,
  editingWikis: emptyDraftWikiListState,
  submittedWikis: emptyDraftWikiListState,
  unapprovedWikis: emptyDraftWikiListState,
  untranslatedWikis: emptyDraftWikiListState,
};

const emptyDraftImages = {
  images: [],
  isInitialLoading: false,
  isLoadingMore: false,
  loadError: null,
  pageInfo: null,
};

const emptyImageDeletionRequests = {
  images: [],
  isInitialLoading: false,
  isLoadingMore: false,
  loadError: null,
  pageInfo: null,
};

function AdminClient({
  draftImageAdapter,
  draftWikiAdapter,
  initialAccountSettingsTab = "accountProfile",
  initialDraftWikis = emptyDraftWikiLists,
  initialIdentity,
  initialPrincipalState = { status: "idle" },
  initialSection = "wiki",
  initialSettingsTab = "profileSettings",
  initialWikiTab = "editingWikis",
  principalAdapter,
  returnTo = null,
}: {
  draftImageAdapter?: AdminDraftImageAdapter;
  draftWikiAdapter?: AdminDraftWikiAdapter;
  initialAccountSettingsTab?: AdminAccountSettingsTab;
  initialDraftWikis?: AdminRouteContext["initialDraftWikis"];
  initialIdentity: AdminRouteContext["initialIdentity"];
  initialPrincipalState?: AdminRouteContext["initialPrincipalState"];
  initialSection?: AdminSection;
  initialSettingsTab?: AdminSettingsTab;
  initialWikiTab?: AdminWikiTab;
  principalAdapter?: AdminPrincipalAdapter;
  returnTo?: string | null;
}) {
  const [activeSection, setActiveSection] = React.useState(initialSection);
  const [activeAccountSettingsTab, setActiveAccountSettingsTab] = React.useState(initialAccountSettingsTab);
  const [activeSettingsTab, setActiveSettingsTab] = React.useState(initialSettingsTab);
  const [activePathname, setActivePathname] = React.useState(() =>
    getInitialAdminPathname({
      initialAccountSettingsTab,
      initialSection,
      initialSettingsTab,
      initialWikiTab,
    }),
  );
  const context: AdminRouteContext = {
    accountScope: getAdminAccountScope(initialIdentity),
    initialDraftImages: emptyDraftImages,
    initialDraftWikis,
    initialIdentity,
    initialImageDeletionRequests: emptyImageDeletionRequests,
    initialPrincipalState,
  };
  window.history.replaceState(null, "", activePathname);
  const handleRouteClick: React.MouseEventHandler<HTMLDivElement> = (event) => {
    const target = event.target;
    const link = target instanceof Element ? target.closest("a") : null;
    const href = link?.getAttribute("href");

    if (!href?.startsWith("/admin")) {
      return;
    }

    event.preventDefault();
    window.history.pushState(null, "", href);
    setActivePathname(href);

    if (href.startsWith("/admin/account")) {
      setActiveSection("accountSettings");
      if (href.endsWith("/documents")) {
        setActiveAccountSettingsTab("accountDocuments");
      } else if (href.endsWith("/invitations")) {
        setActiveAccountSettingsTab("accountInvitations");
      } else if (href.endsWith("/principal-groups")) {
        setActiveAccountSettingsTab("principalGroupManagement");
      } else {
        setActiveAccountSettingsTab("accountProfile");
      }
      return;
    }

    if (href.startsWith("/admin/user")) {
      setActiveSection("settings");
      setActiveSettingsTab(
        href.endsWith("/language")
          ? "languageSettings"
          : href.endsWith("/security")
            ? "securitySettings"
            : "profileSettings",
      );
      return;
    }

    setActiveSection("wiki");
  };

  const activeContent = activeSection === "accountSettings" ? (
    <AccountPageClient activeTab={activeAccountSettingsTab}>
      {activeAccountSettingsTab === "accountDocuments" ? (
        <AccountDocumentsClient />
      ) : activeAccountSettingsTab === "accountInvitations" ? (
        <AccountInvitationsClient />
      ) : activeAccountSettingsTab === "principalGroupManagement" ? (
        <AccountPrincipalGroupsClient />
      ) : (
        <AccountProfileClient />
      )}
    </AccountPageClient>
  ) : activeSection === "settings" ? (
    <UserPageClient activeSettingsTab={activeSettingsTab}>
      {activeSettingsTab === "languageSettings"
        ? <UserLanguageClient />
        : activeSettingsTab === "securitySettings"
          ? <UserSecurityClient />
          : <UserProfileClient />}
    </UserPageClient>
  ) : (
    <WikiSectionClient
      draftImageAdapter={draftImageAdapter}
      draftWikiAdapter={draftWikiAdapter}
      principalAdapter={principalAdapter}
      returnTo={returnTo}
    >
      {renderWikiTestPage(activePathname)}
    </WikiSectionClient>
  );

  return (
    <div onClickCapture={handleRouteClick}>
      <AdminProvider initialIdentity={initialIdentity} initialPrincipalState={initialPrincipalState}>
        <AdminShellClient>
          <AdminRouteProvider key={activePathname} value={context}>{activeContent}</AdminRouteProvider>
        </AdminShellClient>
      </AdminProvider>
    </div>
  );
}

const renderWikiTestPage = (pathname: string) => {
  if (pathname.endsWith("/submitted")) {
    return <SubmittedWikisClient />;
  }

  if (pathname.endsWith("/approved")) {
    return <ApprovedWikisClient />;
  }

  if (pathname.endsWith("/unapproved")) {
    return <UnapprovedWikisClient />;
  }

  if (pathname.endsWith("/untranslated")) {
    return <UntranslatedWikisClient />;
  }

  if (pathname.endsWith("/draft-images")) {
    return <DraftImagesClient />;
  }

  if (pathname.endsWith("/image-deletion-requests")) {
    return <ImageDeletionRequestsClient />;
  }

  return <EditingWikisClient />;
};

const getInitialAdminPathname = ({
  initialAccountSettingsTab,
  initialSection,
  initialSettingsTab,
  initialWikiTab,
}: {
  initialAccountSettingsTab: AdminAccountSettingsTab;
  initialSection: AdminSection;
  initialSettingsTab: AdminSettingsTab;
  initialWikiTab: AdminWikiTab;
}) => {
  if (initialSection === "accountSettings") {
    if (initialAccountSettingsTab === "accountDocuments") {
      return "/admin/account/documents";
    }

    if (initialAccountSettingsTab === "accountInvitations") {
      return "/admin/account/invitations";
    }

    if (initialAccountSettingsTab === "principalGroupManagement") {
      return "/admin/account/principal-groups";
    }

    return "/admin/account/profile";
  }

  if (initialSection === "settings") {
    return initialSettingsTab === "languageSettings"
      ? "/admin/user/language"
      : initialSettingsTab === "securitySettings"
        ? "/admin/user/security"
        : "/admin/user/profile";
  }

  if (initialWikiTab === "submittedWikis") {
    return "/admin/wiki/submitted";
  }

  if (initialWikiTab === "officialCertificationRequest") {
    return "/admin/wiki/official-certification";
  }

  if (initialWikiTab === "approvedWikis") {
    return "/admin/wiki/approved";
  }

  if (initialWikiTab === "unapprovedWikis") {
    return "/admin/wiki/unapproved";
  }

  if (initialWikiTab === "untranslatedWikis") {
    return "/admin/wiki/untranslated";
  }

  if (initialWikiTab === "draftImages") {
    return "/admin/wiki/draft-images";
  }

  if (initialWikiTab === "imageDeletionRequests") {
    return "/admin/wiki/image-deletion-requests";
  }

  return "/admin/wiki/editing";
};

const renderWithQueryClient = (ui: React.ReactElement) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: {
        retry: false,
      },
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
};

const loadCropperImage = () => {
  const image = screen.getByTestId("image-cropper-image") as HTMLImageElement;

  Object.defineProperties(image, {
    naturalWidth: { configurable: true, value: 100 },
    naturalHeight: { configurable: true, value: 100 },
    width: { configurable: true, value: 100 },
    height: { configurable: true, value: 100 },
  });
  fireEvent.load(image);
};

describe("admin page clients", () => {
  it.each(["official_certification_my_read", "official_certification_request", "official_certification_owned_wiki_sync", "related_wiki_list", null])("shows certification management and permits its URL with any supported permission: %s", async (action) => {
    const hasPermission = action !== null;
    navigationMocks.redirect.mockClear();
    const certificationPrincipal = {
      ...principal,
      policies: hasPermission ? [{
        policyIdentifier: "77777777-7777-4777-8777-777777777777",
        name: "AGENCY_SCOPE_OFFICIAL_CERTIFICATION_MY_READ",
        isSystemPolicy: true,
        statements: [{ effect: "allow", actions: [action!], resourceTypes: ["agency"], condition: null }],
      }] : [],
    };
    const agencyIdentity = { ...identity, account: { ...identity.account, accountCategory: "general" } };
    const renderPage = () => renderWithQueryClient(<AdminClient
      initialIdentity={agencyIdentity}
      initialPrincipalState={{ status: "available", principal: certificationPrincipal }}
      initialWikiTab="officialCertificationRequest"
      principalAdapter={createAdapter({ getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "available", principal: certificationPrincipal }) })}
      draftWikiAdapter={createDraftWikiAdapter()}
    />);
    if (hasPermission) {
      renderPage();
      expect(screen.getByRole("tab", { name: "公式認証管理" })).toBeInTheDocument();
      expect(navigationMocks.redirect).not.toHaveBeenCalled();
    } else {
      expect(renderPage).toThrow("redirect:/admin/wiki/editing");
      expect(screen.queryByRole("tab", { name: "公式認証管理" })).not.toBeInTheDocument();
    }
  });

  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,CROPPED_IMAGE");
    useAuthStore.setState({
      identity: null,
      status: "loading",
      sessionVersion: 0,
    });
    vi.mocked(fetchCurrentAuthenticatedIdentity).mockResolvedValue(identity);
    passkeyMocks.list.mockResolvedValue({ ok: true, data: { passkeys: [] } });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.mocked(fetchCurrentAuthenticatedIdentity).mockReset();
    passkeyMocks.list.mockReset();
    navigationMocks.push.mockReset();
  });

  it("renders the sidebar with Wiki selected by default", async () => {
    const adapter = createAdapter();

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={adapter}
      />,
    );

    expect(screen.getByRole("complementary", { name: "管理画面メニュー" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "管理画面メニューを閉じる" }),
    ).toHaveAttribute("aria-expanded", "true");
    expect(screen.queryByRole("button", { name: "概要" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Wiki" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "アカウント設定" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "ユーザー設定" })).not.toHaveAttribute("aria-current");
  });

  it.each([375, 768, 1023, 1024, 1440])("defaults the sidebar by viewport width and allows toggling at %spx", (width) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: width >= 1024,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );
    const open = width >= 1024;
    const toggle = screen.getByRole("button", { name: open ? "管理画面メニューを閉じる" : "管理画面メニューを開く" });
    expect(toggle).toHaveAttribute("aria-expanded", String(open));
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", String(!open));
    fireEvent.click(screen.getByRole("tab", { name: "申請中のWiki" }));
    expect(toggle).toHaveAttribute("aria-expanded", String(!open));
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", String(open));
  });

  it("collapses and expands the sidebar with a persistent toggle", () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "管理画面メニューを閉じる" }));
    fireEvent.click(screen.getByRole("tab", { name: "申請中のWiki" }));
    expect(
      screen.getByRole("button", { name: "管理画面メニューを開く" }),
    ).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "管理画面メニューを開く" }));
    fireEvent.click(screen.getByRole("tab", { name: "編集中のWiki" }));
    expect(
      screen.getByRole("button", { name: "管理画面メニューを閉じる" }),
    ).toHaveAttribute("aria-expanded", "true");
  });

  it("renders the default Wiki page from the initial principal state", async () => {
    const adapter = createAdapter();

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={adapter}
      />,
    );

    expect(await screen.findByRole("heading", { name: "Wiki", level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "編集中のWiki" })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "申請中のWiki" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "画像" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "未承認の画像" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "削除申請画像" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "新規作成" })).toBeInTheDocument();
    expect(screen.queryByText(principal.principalIdentifier)).not.toBeInTheDocument();
    expect(adapter.getCurrentPrincipal).not.toHaveBeenCalled();
  });

  it("renders the draft image page when opened from the direct Wiki route", async () => {
    const draftImageAdapter = createDraftImageAdapter();

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialWikiTab="draftImages"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("tab", { name: "未承認の画像", selected: true })).toBeInTheDocument();
    expect(await screen.findByText("Review image")).toBeInTheDocument();
    expect(screen.getByText("Photo Author")).toBeInTheDocument();
    expect(screen.getByText("CC BY-SA 4.0")).toBeInTheDocument();
    expect(draftImageAdapter.listDraftImages).toHaveBeenCalledWith({
      fallbackErrorMessage: "未承認の画像一覧を読み込めませんでした。",
      cursor: null,
      perPage: 12,
      status: "under_review",
    });
  });

  it("renders the invitation page when opened from the direct account route", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountInvitations"
        initialIdentity={identityWithAccountInvitePolicy}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("heading", { name: "アカウント設定", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "ユーザー招待", selected: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "招待を送信" })).toBeInTheDocument();
  });

  it("renders the language page when opened from the direct user settings route", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="settings"
        initialSettingsTab="languageSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("heading", { name: "ユーザー設定", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "言語", selected: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存" })).toBeInTheDocument();
  });

  it("renders and switches to the security settings tab", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="settings"
        principalAdapter={createAdapter()}
      />,
    );

    const securityTab = screen.getByRole("tab", { name: "セキュリティ" });
    expect(securityTab).toHaveAttribute("href", "/admin/user/security");
    fireEvent.click(securityTab);
    expect(screen.getByRole("tab", { name: "セキュリティ", selected: true })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "パスキー管理" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "外部連携" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "外部連携" })).toHaveAttribute("href", "/admin/user/external-connections");
  });

  it("hides account settings when /auth/me has no account policy", () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identityWithoutAccountPolicies}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    expect(screen.queryByRole("link", { name: "アカウント設定" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ユーザー設定" })).toBeInTheDocument();
  });

  it("shows account document settings for individual account types with account policy", () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={individualIdentityWithAccountPolicy}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    expect(screen.getByRole("link", { name: "アカウント設定" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "ユーザー設定" })).toBeInTheDocument();
  });

  it("saves an empty document set without requiring documents", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify({ documents: [] }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }));
      }
      if (url === "/api/account/my/documents") {
        return Promise.resolve(new Response(JSON.stringify({ documents: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "corporation",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("heading", { name: "書類アップロード", level: 2 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "法人確認書類", level: 3 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "代表者本人確認書類", level: 3 })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "法人向け書類" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("法人所在国")).toHaveValue("japan");
    expect(screen.getByText("法人登記簿")).toBeInTheDocument();
    expect(screen.queryByText("営業許可証")).not.toBeInTheDocument();
    expect(screen.queryByText("定款")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("法人所在国"), { target: { value: "korea" } });
    expect(screen.getByText("営業許可証")).toBeInTheDocument();
    expect(screen.queryByText("法人登記簿")).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("法人所在国"), { target: { value: "other" } });
    expect(screen.getByText("定款")).toBeInTheDocument();
    expect(screen.queryByText("営業許可証")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("書類を保存しました。"),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/accounts/22222222-2222-2222-2222-222222222222/documents",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ documents: [] }) }),
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not allow saving an empty document set when the saved documents could not be loaded", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/account/my/documents") {
        return Promise.reject(new Error("document-list-unavailable"));
      }
      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222", email: "member@example.com",
        type: "corporation", name: "Member Account", status: "active", accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByText("document-list-unavailable")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled();
  });

  it("filters individual account documents by residence country", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/account/my/documents") {
        return Promise.resolve(new Response(JSON.stringify({ documents: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "individual",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={individualIdentityWithAccountPolicy}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("heading", { name: "書類アップロード", level: 2 })).toBeInTheDocument();
    expect(screen.getByLabelText("居住国")).toHaveValue("japan");
    expect(screen.queryByText("住民登録書類")).not.toBeInTheDocument();
    expect(screen.getByText("パスポート")).toBeInTheDocument();
    expect(screen.getByText("運転免許証")).toBeInTheDocument();
    expect(screen.getAllByText("本人の顔写真").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("居住国"), { target: { value: "korea" } });
    expect(screen.getByText("住民登録書類")).toBeInTheDocument();
    expect(screen.getByText("運転免許証")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("居住国"), { target: { value: "other" } });
    expect(screen.getByText("パスポート")).toBeInTheDocument();
    expect(screen.queryByText("住民登録書類")).not.toBeInTheDocument();
    expect(screen.queryByText("運転免許証")).not.toBeInTheDocument();
  });

  it("shows uploaded documents in their upload slots and reveals input after removal", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/account/my/documents") {
        return Promise.resolve(new Response(JSON.stringify({
          documents: [
            {
              documentType: "corporate_registry",
              documentPath: "accounts/documents/corporate_registry.pdf",
              uploadedAt: "2026-08-10T10:00:00Z",
            },
            {
              documentType: "representative_id",
              documentPath: "accounts/documents/representative_id.jpg",
              uploadedAt: "2026-08-10T10:01:00Z",
            },
          ],
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "corporation",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByText("corporate_registry.pdf")).toBeInTheDocument();
    expect(screen.getByAltText("代表者本人確認書類")).toHaveAttribute(
      "src",
      "/api/account/my/documents/representative_id",
    );
    expect(screen.queryByText("アップロード済み書類")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("法人登記簿")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "法人登記簿を削除" }));

    expect(screen.getByLabelText("法人登記簿")).toBeInTheDocument();
    expect(screen.queryByText("corporate_registry.pdf")).not.toBeInTheDocument();
    expect(screen.getByAltText("代表者本人確認書類")).toBeInTheDocument();
  });

  it.each([false, true])("persists removed account documents without selecting new files, remove all: %s", async (removeAll) => {
    let documents = [
      { documentType: "corporate_registry", documentPath: "accounts/documents/corporate_registry.pdf", uploadedAt: "2026-08-10T10:00:00Z" },
      { documentType: "representative_id", documentPath: "accounts/documents/representative_id.jpg", uploadedAt: "2026-08-10T10:01:00Z" },
    ];
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/account/my/documents") {
        return Promise.resolve(new Response(JSON.stringify({ documents }), {
          status: 200, headers: { "Content-Type": "application/json" },
        }));
      }
      if (url === "/api/account/my/documents/representative_id") {
        return Promise.resolve(new Response("retained", {
          status: 200, headers: { "Content-Type": "image/jpeg" },
        }));
      }
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as { documents: { documentType: string; fileContents: string }[] };
        documents = documents.filter((document) => body.documents.some((item) => item.documentType === document.documentType));
        return Promise.resolve(new Response(JSON.stringify({ documents }), {
          status: 201, headers: { "Content-Type": "application/json" },
        }));
      }
      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222", email: "member@example.com",
        type: "corporation", name: "Member Account", status: "active", accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByText("corporate_registry.pdf")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "法人登記簿を削除" }));
    if (removeAll) {
      fireEvent.click(screen.getByRole("button", { name: "代表者本人確認書類を削除" }));
    }
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "POST")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    expect(await screen.findByText("書類を保存しました。")).toBeInTheDocument();
    const saveCall = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(String(saveCall?.[1]?.body))).toEqual({
      documents: removeAll ? [] : [{ documentType: "representative_id", fileContents: "cmV0YWluZWQ=" }],
    });
    await waitFor(() => expect(screen.queryByText("corporate_registry.pdf")).not.toBeInTheDocument());
    if (removeAll) {
      expect(screen.queryByAltText("代表者本人確認書類")).not.toBeInTheDocument();
    } else {
      expect(screen.getByAltText("代表者本人確認書類")).toBeInTheDocument();
    }
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/account/my/documents/corporate_registry")).toBe(false);
    expect(documents).toHaveLength(removeAll ? 0 : 1);
  });

  it.each([true, false])("saves a new document with retained documents: %s", async (retainExisting) => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/account/my/documents") {
        return Promise.resolve(new Response(JSON.stringify({
          documents: retainExisting ? [
            {
              documentType: "passport",
              documentPath: "accounts/documents/passport.jpg",
              uploadedAt: "2026-08-10T10:00:00Z",
            },
            {
              documentType: "selfie",
              documentPath: "accounts/documents/selfie.jpg",
              uploadedAt: "2026-08-10T10:01:00Z",
            },
          ] : [],
        }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      if (url === "/api/account/my/documents/passport") {
        return Promise.resolve(new Response("passport-existing", {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        }));
      }

      if (url === "/api/account/my/documents/selfie") {
        return Promise.resolve(new Response("selfie-existing", {
          status: 200,
          headers: { "Content-Type": "image/jpeg" },
        }));
      }

      if (url === "/api/account/accounts/22222222-2222-2222-2222-222222222222/documents" && init?.method === "POST") {
        return Promise.resolve(new Response(JSON.stringify({
          documents: [
            {
              documentType: "passport",
              documentPath: "accounts/documents/passport.jpg",
              uploadedAt: "2026-08-10T10:00:00Z",
            },
            {
              documentType: "selfie",
              documentPath: "accounts/documents/selfie.jpg",
              uploadedAt: "2026-08-10T10:01:00Z",
            },
            {
              documentType: "driver_license",
              documentPath: "accounts/documents/driver_license.jpg",
              uploadedAt: "2026-08-10T10:02:00Z",
            },
          ],
        }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "individual",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    if (retainExisting) {
      expect(await screen.findByAltText("パスポート")).toBeInTheDocument();
    } else {
      expect(await screen.findByLabelText("運転免許証")).toBeInTheDocument();
    }
    fireEvent.change(screen.getByLabelText("運転免許証"), {
      target: {
        files: [new File(["driver-new"], "driver_license.jpg", { type: "image/jpeg" })],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/account/accounts/22222222-2222-2222-2222-222222222222/documents",
        expect.objectContaining({ method: "POST" }),
      );
    });
    const uploadCall = fetchMock.mock.calls.find(([url, init]) =>
      url === "/api/account/accounts/22222222-2222-2222-2222-222222222222/documents" &&
      init?.method === "POST");
    const requestBody = JSON.parse(String(uploadCall?.[1]?.body));

    expect(requestBody.documents.map((document: { documentType: string }) => document.documentType)).toEqual(retainExisting ? [
      "passport",
      "selfie",
      "driver_license",
    ] : ["driver_license"]);
    if (retainExisting) {
      expect(requestBody.documents[0].fileContents).toBe("cGFzc3BvcnQtZXhpc3Rpbmc=");
      expect(requestBody.documents[1].fileContents).toBe("c2VsZmllLWV4aXN0aW5n");
    }
    expect(await screen.findByText("書類を保存しました。")).toBeInTheDocument();
  });

  it("shows invitation tab only for account:member:invite policy and sends a batched invitation", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/account/invitations") {
        return Promise.resolve(new Response(JSON.stringify([
          {
            invitationIdentifier: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            accountIdentifier: "22222222-2222-2222-2222-222222222222",
            invitedByPrincipalIdentifier: "11111111-1111-1111-1111-111111111111",
            email: "new-member@example.com",
            token: "token",
            status: "pending",
            expiresAt: "2026-07-27T00:00:00Z",
            createdAt: "2026-07-26T00:00:00Z",
          },
        ]), { status: 200, headers: { "Content-Type": "application/json" } }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "corporation",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identityWithAccountInvitePolicy}
        initialPrincipalState={{ status: "idle" }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    expect(await screen.findByRole("tab", { name: "プロフィール" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("tab", { name: "ユーザー招待" }));
    expect(screen.queryByRole("button", { name: "ユーザー招待", hidden: true })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("メールアドレス"), { target: { value: "bad-email" } });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));
    expect(screen.getByRole("alert")).toHaveTextContent("有効なメールアドレスを入力してください。");

    fireEvent.change(screen.getByLabelText("メールアドレス"), { target: { value: "new-member@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));
    expect(screen.getByText("new-member@example.com")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("メールアドレス"), { target: { value: "new-member@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "追加" }));
    expect(screen.getByRole("alert")).toHaveTextContent("同じメールアドレスは追加できません。");

    fireEvent.click(screen.getByRole("button", { name: "招待を送信" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/invitations",
      expect.objectContaining({
        method: "POST",
        credentials: "include",
        body: JSON.stringify({
          accountIdentifier: "22222222-2222-2222-2222-222222222222",
          inviterPrincipalIdentifier: "33333333-3333-3333-3333-333333333333",
          emails: ["new-member@example.com"],
        }),
      }),
    ));
    expect(await screen.findByRole("status")).toHaveTextContent("招待を送信しました。");
    expect(screen.queryByText("new-member@example.com")).not.toBeInTheDocument();
  });

  it("does not show invitation tab without account:member:invite policy", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      accountIdentifier: "22222222-2222-2222-2222-222222222222",
      email: "member@example.com",
      type: "corporation",
      name: "Member Account",
      status: "active",
      accountCategory: "standard",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    expect(await screen.findByRole("tab", { name: "プロフィール" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "ユーザー招待" })).not.toBeInTheDocument();
  });

  it("shows affiliation tab when nested account category satisfies the affiliation request policy", async () => {
    const agencyIdentityWithAffiliationPolicy = {
      ...identity,
      account: {
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "corporation",
        name: "Member Account",
        status: "active",
        accountCategory: "agency",
      },
      accountEffectivePolicies: [
        ...identity.accountEffectivePolicies,
        {
          policyIdentifier: "99999999-9999-9999-9999-999999999995",
          name: "AFFILIATION_REQUEST_CREATE",
          isSystemPolicy: true,
          statements: [
            {
              effect: "allow",
              actions: ["account:affiliation-request:create"],
              resourceTypes: ["ACCOUNT"],
              condition: {
                clauses: [
                  {
                    field: "resource:accountCategory",
                    operator: "in",
                    value: ["talent", "agency"],
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(agencyIdentityWithAffiliationPolicy.account), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={agencyIdentityWithAffiliationPolicy}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    expect(await screen.findByRole("tab", { name: "プロフィール" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "アフィリエーション管理" })).toBeInTheDocument();
  });

  it("hides corporation-only account tabs for individual accounts", async () => {
    const individualIdentityWithCorporationOnlyPolicies = {
      ...identity,
      accountType: "individual",
      accountEffectivePolicies: [
        {
          policyIdentifier: "99999999-9999-9999-9999-999999999997",
          name: "CORPORATION_ONLY_ACCOUNT_ADMIN",
          isSystemPolicy: true,
          statements: [
            {
              effect: "allow",
              actions: ["account:member:invite", "account:principal-group:manage"],
              resourceTypes: ["ACCOUNT"],
              condition: {
                clauses: [
                  {
                    field: "resource:accountType",
                    operator: "eq",
                    value: "corporation",
                  },
                ],
              },
            },
            {
              effect: "allow",
              actions: ["account:update"],
              resourceTypes: ["ACCOUNT"],
              condition: {
                clauses: [
                  {
                    field: "resource:accountType",
                    operator: "eq",
                    value: "corporation",
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      accountIdentifier: "22222222-2222-2222-2222-222222222222",
      email: "member@example.com",
      type: "individual",
      name: "Member Account",
      status: "active",
      accountCategory: "standard",
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={individualIdentityWithCorporationOnlyPolicies}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    expect(await screen.findByRole("tab", { name: "プロフィール" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "書類アップロード" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "ユーザー招待" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "ユーザー権限管理" })).not.toBeInTheDocument();
  });

  it("shows account members with editable multiple principal group memberships", async () => {
    const member = {
      status: "active",
      principalIdentifier: "33333333-3333-3333-3333-333333333333",
      identityIdentifier: "11111111-1111-1111-1111-111111111111",
      identityName: "member",
      email: "member@example.com",
      principalGroups: [
        {
          principalGroupIdentifier: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          name: "Default",
          isDefault: true,
        },
      ],
    };
    const groups = [
      {
        principalGroupIdentifier: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        name: "Managers",
        description: "Manages account members and their permissions.",
        roleIdentifiers: [],
        isDefault: false,
        members: [],
      },
      {
        principalGroupIdentifier: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        name: "Default",
        roleIdentifiers: [],
        isDefault: true,
        members: [member],
      },
    ];
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/account/members") {
        return Promise.resolve(new Response(JSON.stringify({ members: [member] }), { status: 200 }));
      }
      if (url === "/api/account/principal-groups") {
        return Promise.resolve(new Response(JSON.stringify({ principalGroups: groups }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "corporation",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identityWithPrincipalGroupManagePolicy}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    fireEvent.click(await screen.findByRole("tab", { name: "ユーザー権限管理" }));
    expect(await screen.findByRole("heading", { name: "ユーザー権限管理" })).toBeInTheDocument();
    expect(screen.getByText("ユーザーごとのステータスと所属権限グループを編集し、最後に一括保存します。")).toBeInTheDocument();
    expect(screen.queryByText("デフォルトグループ")).not.toBeInTheDocument();
    expect(screen.queryByText("カスタムグループ")).not.toBeInTheDocument();
    expect(await screen.findByText("Default")).toBeInTheDocument();
    expect(screen.getByText("member")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "所属グループを編集" }));
    expect(screen.getByLabelText("Default")).toBeChecked();
    expect(screen.getByLabelText("Managers")).not.toBeChecked();
    expect(screen.getByLabelText("Managers")).toHaveAccessibleDescription("Manages account members and their permissions.");
  });

  it("loads account information and saves the full profile", async () => {
    const updatedAddress = {
      countryCode: "JP",
      administrativeAreaCode: "27",
      postalCode: "530-0001",
      locality: "大阪市北区",
      addressLine1: "梅田1-1-1",
      addressLine2: "2F",
    };
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/account/accounts/22222222-2222-2222-2222-222222222222" && init?.method === "PUT") {
        return Promise.resolve(new Response(JSON.stringify({
          accountIdentifier: "22222222-2222-2222-2222-222222222222",
          email: "member@example.com",
          type: "individual",
          name: "Updated Account",
          status: "active",
          accountCategory: "standard",
          phone: "06-1234-5678",
          address: updatedAddress,
        }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "individual",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
        phone: "03-1234-5678",
        address: {
          countryCode: "JP",
          administrativeAreaCode: "13",
          postalCode: "100-0001",
          locality: "千代田区",
          addressLine1: "丸の内1-1-1",
          addressLine2: "1F",
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    expect(await screen.findByRole("heading", { name: "アカウント設定", level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole("tab", { name: "プロフィール" })).toBeInTheDocument();
    expect(await screen.findByLabelText("アカウント名")).toHaveValue("Member Account");
    expect(screen.getByLabelText("電話番号")).toHaveValue("03-1234-5678");
    expect(screen.getByLabelText("国")).toHaveValue("JP");
    expect(screen.getByLabelText("都道府県")).toHaveValue("13");
    expect(screen.getByRole("option", { name: "東京都" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "大阪府" })).toBeInTheDocument();
    expect(screen.getByLabelText("郵便番号")).toHaveValue("100-0001");
    expect(screen.getByLabelText("市区町村")).toHaveValue("千代田区");
    expect(screen.getByLabelText("住所1")).toHaveValue("丸の内1-1-1");
    expect(screen.getByLabelText("住所2")).toHaveValue("1F");
    const addressFieldLabels = ["住所1", "住所2", "市区町村", "都道府県", "郵便番号", "国"];
    const addressFields = addressFieldLabels.map((label) => screen.getByLabelText(label));
    expect(addressFields).toEqual([...addressFields].sort((left, right) =>
      left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    expect(screen.getByLabelText("メールアドレス")).toHaveValue("member@example.com");
    expect(screen.getByLabelText("メールアドレス")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("アカウント名"), { target: { value: " Updated Account " } });
    fireEvent.change(screen.getByLabelText("電話番号"), { target: { value: " 06-1234-5678 " } });
    fireEvent.change(screen.getByLabelText("国"), { target: { value: "US" } });
    expect(screen.getByLabelText("都道府県")).toHaveValue("");
    expect(screen.getByRole("option", { name: "フロリダ" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "東京都" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("国"), { target: { value: "FR" } });
    expect(screen.queryByLabelText("都道府県")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("国"), { target: { value: updatedAddress.countryCode } });
    fireEvent.change(screen.getByLabelText("都道府県"), { target: { value: updatedAddress.administrativeAreaCode } });
    fireEvent.change(screen.getByLabelText("郵便番号"), { target: { value: updatedAddress.postalCode } });
    fireEvent.change(screen.getByLabelText("市区町村"), { target: { value: updatedAddress.locality } });
    fireEvent.change(screen.getByLabelText("住所1"), { target: { value: updatedAddress.addressLine1 } });
    fireEvent.change(screen.getByLabelText("住所2"), { target: { value: updatedAddress.addressLine2 } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/accounts/22222222-2222-2222-2222-222222222222",
      expect.objectContaining({
        method: "PUT",
        credentials: "include",
      }),
    ));
    const updateCall = fetchMock.mock.calls.find(([url, init]) =>
      url === "/api/account/accounts/22222222-2222-2222-2222-222222222222" &&
      init?.method === "PUT");
    expect(JSON.parse(String(updateCall?.[1]?.body))).toEqual({
      accountName: "Updated Account",
      phone: "06-1234-5678",
      address: updatedAddress,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("アカウント設定を保存しました。");
    expect(screen.getByLabelText("アカウント名")).toHaveValue("Updated Account");
    expect(screen.getByLabelText("電話番号")).toHaveValue("06-1234-5678");
  });

  it("sends null for empty phone and address fields", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/account/accounts/22222222-2222-2222-2222-222222222222" && init?.method === "PUT") {
        return Promise.resolve(new Response(JSON.stringify({
          accountIdentifier: "22222222-2222-2222-2222-222222222222",
          email: "member@example.com",
          type: "individual",
          name: "Member Account",
          status: "active",
          accountCategory: "standard",
          phone: null,
          address: null,
        }), { status: 200, headers: { "Content-Type": "application/json" } }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "individual",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
        phone: "03-1234-5678",
        address: {
          countryCode: "JP",
          administrativeAreaCode: "13",
          postalCode: "100-0001",
          locality: "千代田区",
          addressLine1: "丸の内1-1-1",
          addressLine2: "1F",
        },
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));
    expect(await screen.findByLabelText("電話番号")).toHaveValue("03-1234-5678");
    fireEvent.change(screen.getByLabelText("電話番号"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("国"), { target: { value: "" } });
    expect(screen.queryByLabelText("都道府県")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("郵便番号"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("市区町村"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("住所1"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("住所2"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/account/accounts/22222222-2222-2222-2222-222222222222",
      expect.objectContaining({
        method: "PUT",
        credentials: "include",
      }),
    ));
    const updateCall = fetchMock.mock.calls.find(([url, init]) =>
      url === "/api/account/accounts/22222222-2222-2222-2222-222222222222" &&
      init?.method === "PUT");
    expect(JSON.parse(String(updateCall?.[1]?.body))).toEqual({
      accountName: "Member Account",
      phone: null,
      address: null,
    });
  });

  it("shows account profile as read-only without account:update", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      accountIdentifier: "22222222-2222-2222-2222-222222222222",
      email: "member@example.com",
      type: "individual",
      name: "Member Account",
      status: "active",
      accountCategory: "standard",
      phone: "03-1234-5678",
      address: {
        countryCode: "JP",
        administrativeAreaCode: "13",
        postalCode: "100-0001",
        locality: "千代田区",
        addressLine1: "丸の内1-1-1",
        addressLine2: "1F",
      },
    }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identityWithAccountReadOnlyPolicy}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "アカウント設定" }));

    expect(await screen.findByRole("tab", { name: "プロフィール" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "書類アップロード" })).toBeInTheDocument();
    expect(await screen.findByLabelText("アカウント名")).toBeDisabled();
    expect(screen.getByLabelText("メールアドレス")).toHaveValue("member@example.com");
    expect(screen.getByLabelText("メールアドレス")).toBeDisabled();
    expect(screen.getByLabelText("電話番号")).toBeDisabled();
    expect(screen.getByLabelText("住所1")).toBeDisabled();
    expect(screen.getByRole("button", { name: "保存" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("アカウント更新権限がないため、プロフィールは変更できません。");
  });

  it("allows document upload without account:update", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/account/my/documents") {
        return Promise.resolve(new Response(JSON.stringify({ documents: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      }

      return Promise.resolve(new Response(JSON.stringify({
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
        email: "member@example.com",
        type: "individual",
        name: "Member Account",
        status: "active",
        accountCategory: "standard",
      }), { status: 200, headers: { "Content-Type": "application/json" } }));
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialAccountSettingsTab="accountDocuments"
        initialIdentity={identityWithAccountReadOnlyPolicy}
        initialPrincipalState={{ status: "available", principal }}
        initialSection="accountSettings"
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("button", { name: "保存" })).toBeEnabled();
    expect(screen.getByLabelText("居住国")).toBeEnabled();
    expect(screen.getByLabelText("パスポート")).toBeEnabled();
  });

  it("shows profile settings and saves identityName without socialConnections", async () => {
    vi.mocked(fetchCurrentAuthenticatedIdentity).mockResolvedValue({
      ...identity,
      identityName: "updated member",
      profileImage: null,
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        identityIdentifier: identity.identityIdentifier,
        identityName: "updated member",
        email: identity.email,
        language: "ja",
        profileImage: null,
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "ユーザー設定" }));
    expect(await screen.findByRole("heading", { name: "ユーザー設定", level: 1 })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("tab", { name: "プロフィール" }));
    expect(screen.getByLabelText("メールアドレス")).toHaveValue(identity.email);
    expect(screen.getByLabelText("メールアドレス")).toBeDisabled();
    fireEvent.change(screen.getByLabelText("ログイン中ユーザー名"), {
      target: { value: "updated member" },
    });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/identity",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          identityName: "updated member",
          language: "ja",
        }),
      }),
    ));
    expect(fetchMock.mock.calls[0]?.[1]?.body).not.toContain("socialConnections");
    expect(await screen.findByRole("status")).toHaveTextContent("設定を保存しました。");
    expect(useAuthStore.getState().identity).toMatchObject({
      identityName: "updated member",
      accountEffectivePolicies: identity.accountEffectivePolicies,
      accountType: "corporation",
      profileImage: null,
    });
  });

  it.each([
    ["png", "image/png"],
    ["svg", "image/svg+xml"],
  ])("sends selected %s profile image as base64EncodedImage when saving profile settings", async (extension, mimeType) => {
    function MockFileReader(this: {
      onload: (() => void) | null;
      onerror: (() => void) | null;
      readAsDataURL: () => void;
      result: string | ArrayBuffer | null;
    }) {
      this.onload = null;
      this.onerror = null;
      this.result = null;
      this.readAsDataURL = () => {
        this.result = `data:${mimeType};base64,PROFILE_IMAGE`;
        this.onload?.();
      };
    }

    vi.stubGlobal("FileReader", MockFileReader);
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        identityIdentifier: identity.identityIdentifier,
        identityName: identity.identityName,
        email: identity.email,
        language: "ja",
        profileImage: "https://images.example.test/member.png",
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "ユーザー設定" }));
    fireEvent.click(await screen.findByRole("tab", { name: "プロフィール" }));
    fireEvent.change(screen.getByLabelText("画像を選択"), {
      target: { files: [new File(["image"], `profile.${extension}`, { type: mimeType })] },
    });
    await screen.findByText("プロフィール画像を切り取る");
    loadCropperImage();
    fireEvent.click(screen.getByRole("button", { name: "切り取りを確定" }));
    await waitFor(() =>
      expect(screen.getByRole("img", { name: "プロフィール画像プレビュー" })).toHaveAttribute(
        "src",
        "data:image/png;base64,CROPPED_IMAGE",
      ),
    );
    expect(screen.getByLabelText("画像を選択")).toHaveClass("sr-only");
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/identity",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          identityName: "member",
          language: "ja",
          base64EncodedImage: "data:image/png;base64,CROPPED_IMAGE",
        }),
      }),
    ));
  });

  it("sends null base64EncodedImage when deleting the profile image", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        identityIdentifier: identity.identityIdentifier,
        identityName: identity.identityName,
        email: identity.email,
        language: "ja",
        profileImage: "https://images.example.test/stale-member.png",
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={{
          ...identity,
          profileImage: "https://images.example.test/member.png",
        }}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "ユーザー設定" }));
    fireEvent.click(await screen.findByRole("tab", { name: "プロフィール" }));
    expect(screen.getByRole("img", { name: "プロフィール画像プレビュー" })).toHaveAttribute(
      "src",
      "https://images.example.test/member.png",
    );

    fireEvent.click(screen.getByRole("button", { name: "画像を削除" }));
    expect(screen.queryByRole("img", { name: "プロフィール画像プレビュー" })).not.toBeInTheDocument();
    expect(screen.getByText("画像なし")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/identity",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          identityName: "member",
          language: "ja",
          base64EncodedImage: null,
        }),
      }),
    ));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("設定を保存しました。"));
    expect(screen.queryByRole("img", { name: "プロフィール画像プレビュー" })).not.toBeInTheDocument();
    expect(useAuthStore.getState().identity).toMatchObject({
      identityName: "member",
      accountEffectivePolicies: identity.accountEffectivePolicies,
      accountType: "corporation",
    });
  });

  it("saves language settings through the identity update API", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({
        identityIdentifier: identity.identityIdentifier,
        identityName: identity.identityName,
        email: identity.email,
        language: "en",
        profileImage: null,
      }), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(screen.getByRole("link", { name: "ユーザー設定" }));
    fireEvent.click(await screen.findByRole("tab", { name: "言語" }));
    fireEvent.change(screen.getByLabelText("言語"), { target: { value: "en" } });
    fireEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      "/api/identity",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({
          identityName: "member",
          language: "en",
        }),
      }),
    ));
    await waitFor(() => expect(fetchCurrentAuthenticatedIdentity).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("link", { name: "アカウント設定" })).toBeInTheDocument();
    expect(useAuthStore.getState().identity).toMatchObject({
      accountEffectivePolicies: identity.accountEffectivePolicies,
      accountType: "corporation",
    });
  });

  it("creates a draft wiki from the dialog using the selected language defaulted from the header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          language: "ja",
          name: "New Wiki",
          resourceType: "group",
          status: "pending",
          wikiIdentifier: "88888888-8888-4888-8888-888888888888",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiAutoCreatePrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });

    expect(dialog).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("備考（任意）")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成" }));
    fireEvent.change(within(dialog).getByLabelText("備考（任意）"), {
      target: { value: "自動生成向けの備考" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "手動作成" }));
    expect(within(dialog).queryByLabelText("備考（任意）")).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText("言語")).toHaveValue("ja");

    fireEvent.change(within(dialog).getByLabelText("言語"), {
      target: { value: "en" },
    });
    fireEvent.change(within(dialog).getByLabelText("名前"), {
      target: { value: "New Wiki" },
    });
    fireEvent.change(within(dialog).getByLabelText("Slug"), {
      target: { value: "new-wiki" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "新規作成" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/wiki/draft-wikis",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            language: "en",
            resourceType: "group",
            slug: "gr-new-wiki",
            basic: {
              name: "New Wiki",
              resourceType: "group",
            },
            sections: [],
          }),
        }),
      ),
    );
    expect(navigationMocks.push).toHaveBeenCalledWith("/wiki/88888888-8888-4888-8888-888888888888/edit?resourceType=group");
  });

  it("does not show the auto-create mode for principals with only basic editing", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: basicEditingPrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });

    expect(within(dialog).queryByRole("button", { name: "自動生成" })).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole("button", { name: "キャンセル" })).toHaveLength(1);
    expect(within(dialog).getByRole("button", { name: "新規作成" })).toBeInTheDocument();
  });

  it("shows the auto-create switch only when automatic create is allowed", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiAutoCreatePrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });

    expect(within(dialog).getByRole("button", { name: "自動生成" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "空の下書き" })).not.toBeInTheDocument();
    expect(within(dialog).getAllByRole("button", { name: "キャンセル" })).toHaveLength(1);

    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成" }));
    expect(within(dialog).getByRole("button", { name: "手動作成" })).toBeInTheDocument();
  });

  it("switches related Wiki fields by resource type in auto-create mode", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiAutoCreatePrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });
    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成" }));

    expect(within(dialog).getByLabelText("関連事務所: 検索キーワード")).toBeEnabled();
    expect(within(dialog).queryByLabelText("関連グループ: 検索キーワード")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("選択肢はまだありません")).not.toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("リソース種別"), {
      target: { value: "song" },
    });

    expect(within(dialog).getByLabelText("関連事務所: 検索キーワード")).toBeEnabled();
    expect(within(dialog).getByLabelText("関連グループ: 検索キーワード")).toBeEnabled();
    expect(within(dialog).getByLabelText("関連タレント: 検索キーワード")).toBeEnabled();

    for (const resourceType of ["agency", "group", "song", "talent"]) {
      fireEvent.change(within(dialog).getByLabelText("リソース種別"), {
        target: { value: resourceType },
      });
      const notes = within(dialog).getByLabelText("備考（任意）");
      expect(notes).toBeEnabled();
      expect(notes).toHaveAttribute("maxlength", "2000");
      expect(notes).not.toBeRequired();
    }
  });

  it("auto-creates a draft wiki with the normalized request slug and navigates with the returned ID", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/wiki/master-search")) {
        const parsedUrl = new URL(url, "https://app.example.test");
        const resourceType = parsedUrl.searchParams.get("resourceType");
        const item = resourceType === "agency"
          ? { id: "agency-wiki-1", name: "JYP Entertainment", slug: "ag-jyp", resourceType: "agency" }
          : resourceType === "group"
            ? { id: "group-wiki-1", name: "TWICE", slug: "gr-twice", resourceType: "group" }
            : { id: "talent-wiki-1", name: "MOMO", slug: "tl-momo", resourceType: "talent" };

        return Promise.resolve(
          new Response(JSON.stringify({ wikis: [item] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }

      return Promise.resolve(
        new Response(
          JSON.stringify({
            language: "ja",
            name: "Generated Wiki",
            resourceType: "song",
            status: "pending",
            wikiIdentifier: "99999999-9999-4999-8999-999999999999",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiAutoCreatePrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });
    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成" }));
    fireEvent.change(within(dialog).getByLabelText("リソース種別"), {
      target: { value: "song" },
    });

    const searchAndSelect = async (label: string, keyword: string, option: string) => {
      const input = within(dialog).getByLabelText(`${label}: 検索キーワード`);
      fireEvent.change(input, {
        target: { value: keyword },
      });
      fireEvent.keyDown(input, { key: "Enter" });
      fireEvent.click(await within(dialog).findByRole("button", { name: new RegExp(option) }));
    };

    await searchAndSelect("関連事務所", "jyp", "JYP Entertainment");
    await searchAndSelect("関連グループ", "twice", "TWICE");
    await searchAndSelect("関連タレント", "momo", "MOMO");

    fireEvent.change(within(dialog).getByLabelText("名前"), {
      target: { value: "Generated Wiki" },
    });
    fireEvent.change(within(dialog).getByLabelText("Slug"), {
      target: { value: "generated-wiki" },
    });
    fireEvent.change(within(dialog).getByLabelText("備考（任意）"), {
      target: { value: "  以前は別のグループに所属  " },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成で作成" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/wiki/draft-wikis/auto-create",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            resourceType: "song",
            language: "ja",
            name: "Generated Wiki",
            slug: "sg-generated-wiki",
            notes: "以前は別のグループに所属",
            agencyIdentifier: "agency-wiki-1",
            groupIdentifiers: ["group-wiki-1"],
            talentIdentifiers: ["talent-wiki-1"],
          }),
        }),
      ),
    );
    expect(navigationMocks.push).toHaveBeenCalledWith("/wiki/99999999-9999-4999-8999-999999999999/edit?resourceType=song");
  });

  it("keeps the auto-create dialog open when auto-create fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "auto-create failed" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiAutoCreatePrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });
    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成" }));
    fireEvent.change(within(dialog).getByLabelText("名前"), {
      target: { value: "Generated Wiki" },
    });
    fireEvent.change(within(dialog).getByLabelText("Slug"), {
      target: { value: "generated-wiki" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "自動生成で作成" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("auto-create failed");
    expect(screen.getByRole("dialog", { name: "Wikiを新規作成" })).toBeInTheDocument();
    expect(navigationMocks.push).not.toHaveBeenCalled();
  });

  it("keeps the create dialog open when draft wiki creation fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ message: "slug already exists" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "新規作成" }));
    const dialog = screen.getByRole("dialog", { name: "Wikiを新規作成" });

    fireEvent.change(within(dialog).getByLabelText("名前"), {
      target: { value: "Existing Wiki" },
    });
    fireEvent.change(within(dialog).getByLabelText("Slug"), {
      target: { value: "existing-wiki" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "新規作成" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("slug already exists");
    expect(screen.getByRole("dialog", { name: "Wikiを新規作成" })).toBeInTheDocument();
    expect(navigationMocks.push).not.toHaveBeenCalled();
  });

  it("refetches identity on activation when the initial payload has no account id", async () => {
    const adapter = createAdapter({
      getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "missing" }),
    });
    const identityWithoutAccount = {
      identityIdentifier: "11111111-1111-1111-1111-111111111111",
      identityName: "member",
      email: "member@example.com",
      language: "ja",
      account: { status: "active" },
    };
    vi.mocked(fetchCurrentAuthenticatedIdentity).mockResolvedValue({
      ...identityWithoutAccount,
      account: {
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
      },
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identityWithoutAccount}
        initialPrincipalState={{ status: "missing" }}
        principalAdapter={adapter}
      />,
    );

    const activateButton = screen.getByRole("button", {
      name: "Wiki collaborator を有効化",
    });
    expect(activateButton).toBeEnabled();
    fireEvent.click(activateButton);

    await waitFor(() =>
      expect(adapter.createPrincipal).toHaveBeenCalledWith({
        identityIdentifier: "11111111-1111-1111-1111-111111111111",
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
      }),
    );
  });

  it("opens the image category and loads under review draft images", async () => {
    const draftImageAdapter = createDraftImageAdapter();

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("heading", { name: "Wiki", level: 1 })).toBeInTheDocument();
    expect(
      await screen.findByRole("tablist", { name: "Wiki タブ" }),
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    expect(await screen.findByRole("tab", { name: "未承認の画像" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await waitFor(() =>
      expect(draftImageAdapter.listDraftImages).toHaveBeenCalledWith({
        fallbackErrorMessage: "未承認の画像一覧を読み込めませんでした。",
        cursor: null,
        perPage: 12,
        status: "under_review",
      }),
    );
    expect(screen.getByRole("link", { name: "k-pool archive" })).toHaveAttribute(
      "href",
      "https://source.example.test/review.png",
    );
    expect(
      screen.queryByRole("link", { name: "https://source.example.test/review.png" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "レビュー対象 Wiki（ja）" })).toHaveAttribute(
      "href",
      "/ja/wiki/review-wiki",
    );
    expect(screen.queryByText("group")).not.toBeInTheDocument();
    expect(screen.queryByText("under_review")).not.toBeInTheDocument();
    expect(screen.queryByText("pending")).not.toBeInTheDocument();
  });


  it("shows image deletion request tab after draft images and requires rejection reasons", async () => {
    const draftImageAdapter = createDraftImageAdapter();

    const initialList = draftImageAdapter.listImageDeletionRequests;
    draftImageAdapter.listImageDeletionRequests = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ images: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toContain("未承認の画像");
    expect(tabs.map((tab) => tab.textContent)).toContain("削除申請画像");
    expect(tabs.findIndex((tab) => tab.textContent === "削除申請画像")).toBe(
      tabs.findIndex((tab) => tab.textContent === "未承認の画像") + 1,
    );

    fireEvent.click(screen.getByRole("tab", { name: "削除申請画像" }));
    await waitFor(() =>
      expect(draftImageAdapter.listImageDeletionRequests).toHaveBeenCalledWith({
        fallbackErrorMessage: "削除申請画像一覧を読み込めませんでした。",
        page: 1,
        perPage: 12,
      }),
    );
    expect(await screen.findByText("Deletion Requester")).toBeInTheDocument();
    expect(screen.getByText("requester@example.test")).toBeInTheDocument();
    expect(screen.getByText("Rights concern")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "削除を承認" }));

    await waitFor(() =>
      expect(draftImageAdapter.approveImageDeletionRequest).toHaveBeenCalledWith({
        fallbackErrorMessage: "画像削除申請を承認できませんでした。",
        imageIdentifier: imageDeletionRequest.imageIdentifier,
      }),
    );
    expect(await screen.findByText("削除申請画像はありません")).toBeInTheDocument();
  });

  it("rejects image deletion requests and removes reviewed items", async () => {
    const draftImageAdapter = createDraftImageAdapter();

    const initialList = draftImageAdapter.listImageDeletionRequests;
    draftImageAdapter.listImageDeletionRequests = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ images: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "削除申請画像" }));
    expect(await screen.findByText("Deletion Requester")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "削除を却下" }));
    const dialog = screen.getByRole("dialog", { name: "画像削除申請を却下" });
    fireEvent.change(within(dialog).getByLabelText("拒否理由"), {
      target: { value: "Keep this image" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "送信" }));

    await waitFor(() =>
      expect(draftImageAdapter.rejectImageDeletionRequest).toHaveBeenCalledWith({
        fallbackErrorMessage: "画像削除申請を却下できませんでした。",
        imageIdentifier: imageDeletionRequest.imageIdentifier,
        requestBody: { rejectReason: "Keep this image" },
      }),
    );
    expect(await screen.findByText("削除申請画像はありません")).toBeInTheDocument();
  });

  it("shows review errors without removing image deletion requests", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      approveImageDeletionRequest: vi.fn().mockRejectedValue(new Error("承認に失敗しました")),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "削除申請画像" }));
    expect(await screen.findByText("Deletion Requester")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "削除を承認" }));

    expect(await screen.findByText("承認に失敗しました")).toHaveAttribute("role", "alert");
    expect(screen.getByText("Deletion Requester")).toBeInTheDocument();
  });

  it("does not preview image deletion request URLs that are outside the trusted image host policy", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      listImageDeletionRequests: vi.fn().mockResolvedValue({
        images: [{ ...imageDeletionRequest, url: "https://tracker.example.test/delete.png" }],
        current_page: 1,
        last_page: 1,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "削除申請画像" }));

    expect(await screen.findByText("画像URLを確認できないためプレビューを表示できません。")).toBeInTheDocument();
    expect(screen.queryByAltText("Deletion image")).not.toBeInTheDocument();
  });

  it("hides image deletion request tab for principals without image review permission", async () => {
    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: basicEditingPrincipal }}
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("tab", { name: "編集中のWiki" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "削除申請画像" })).not.toBeInTheDocument();
  });

  it("loads editing draft wikis by default and submitted draft wikis on tab selection", async () => {
    const draftWikiAdapter = createDraftWikiAdapter();

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
	          approvedWikis: emptyDraftWikiListState,
	          editingWikis: draftWikiListState,
	          submittedWikis: emptyDraftWikiListState,
	          unapprovedWikis: emptyDraftWikiListState,
	          untranslatedWikis: emptyDraftWikiListState,
	        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("tab", { name: "編集中のWiki" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(draftWikiAdapter.listMyDraftWikis).toHaveBeenCalledWith(expect.objectContaining({ statuses: ["pending", "rejected"] }));
    expect(draftWikiAdapter.listManagedDraftWikis).not.toHaveBeenCalled();
    expect(await screen.findByRole("link", { name: "編集中 Wiki" })).toHaveAttribute(
      "href",
      "/wiki/88888888-8888-8888-8888-888888888888/edit?resourceType=group",
    );
    expect(screen.getByRole("link", { name: "編集中 Wiki" }).closest("article")?.getAttribute("style")).toContain(
      'url("https://images.example.test/editing-wiki.webp")',
    );
    expect(screen.getByText("グループ")).toBeInTheDocument();
    expect(screen.getByText("編集中", { selector: "dd" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "申請中のWiki" }));
    await waitFor(() =>
      expect(draftWikiAdapter.listMyDraftWikis).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki 下書き一覧を読み込めませんでした。",
        cursor: null,
        perPage: 12,
        statuses: ["under_review"],
      }),
    );
    expect(await screen.findByRole("link", { name: "編集中 Wiki" })).toHaveAttribute(
      "href",
      "/wiki/88888888-8888-8888-8888-888888888888/edit?resourceType=group",
    );
  });

  it("withdraws a submitted draft wiki and removes it from the list", async () => {
    const submittedWiki = {
      ...draftWiki,
      name: "申請中 Wiki",
      status: "under_review" as const,
    };
    const draftWikiAdapter = createDraftWikiAdapter({
      listMyDraftWikis: vi.fn().mockImplementation(({ statuses }) => Promise.resolve({
        wikis: statuses.includes("under_review") ? [submittedWiki] : [],
        next_cursor: null,
        total: statuses.includes("under_review") ? 1 : 0,
        per_page: 12,
      })),
    });

    const initialList = draftWikiAdapter.listMyDraftWikis;
    draftWikiAdapter.listMyDraftWikis = vi.fn()
      .mockImplementationOnce(initialList)
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ wikis: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
          approvedWikis: emptyDraftWikiListState,
          editingWikis: emptyDraftWikiListState,
          submittedWikis: {
            ...draftWikiListState,
            wikis: [submittedWiki],
          },
          unapprovedWikis: emptyDraftWikiListState,
          untranslatedWikis: emptyDraftWikiListState,
        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "申請中のWiki" }));
    expect(await screen.findByRole("button", { name: "取り下げ" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "取り下げ" }));

    await waitFor(() =>
      expect(draftWikiAdapter.withdrawDraftWiki).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki の申請を取り下げできませんでした。",
        wikiId: draftWiki.wikiIdentifier,
      }),
    );
    expect(await screen.findByText("申請中のWikiはありません")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "編集中のWiki" }));
    await waitFor(() =>
      expect(draftWikiAdapter.listMyDraftWikis).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki 下書き一覧を読み込めませんでした。",
        cursor: null,
        perPage: 12,
        statuses: ["pending", "rejected"],
      }),
    );
  });

  it("shows a retryable error when submitted draft wiki withdrawal fails", async () => {
    const submittedWiki = {
      ...draftWiki,
      name: "申請中 Wiki",
      status: "under_review" as const,
    };
    const draftWikiAdapter = createDraftWikiAdapter({
      listMyDraftWikis: vi.fn().mockResolvedValue({
        wikis: [submittedWiki],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
      withdrawDraftWiki: vi.fn().mockRejectedValue(new Error("wiki withdraw failed")),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
          approvedWikis: emptyDraftWikiListState,
          editingWikis: emptyDraftWikiListState,
          submittedWikis: {
            ...draftWikiListState,
            wikis: [submittedWiki],
          },
          unapprovedWikis: emptyDraftWikiListState,
          untranslatedWikis: emptyDraftWikiListState,
        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "申請中のWiki" }));
    fireEvent.click(await screen.findByRole("button", { name: "取り下げ" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("wiki withdraw failed");
    expect(screen.getByRole("button", { name: "取り下げ" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "申請中 Wiki" })).toBeInTheDocument();
  });

  it("shows a delete action for editing draft wikis and skips deletion when cancelled", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const draftWikiAdapter = createDraftWikiAdapter();

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
          approvedWikis: emptyDraftWikiListState,
          editingWikis: draftWikiListState,
          submittedWikis: emptyDraftWikiListState,
          unapprovedWikis: emptyDraftWikiListState,
          untranslatedWikis: emptyDraftWikiListState,
        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "削除" }));

    expect(confirm).toHaveBeenCalledWith("この Wiki 下書きを削除します。よろしいですか？");
    expect(draftWikiAdapter.deleteDraftWiki).not.toHaveBeenCalled();
    expect(screen.getByText("編集中 Wiki")).toBeInTheDocument();
  });

  it("deletes an editing draft wiki and removes it from the list", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const draftWikiAdapter = createDraftWikiAdapter();

    const initialList = draftWikiAdapter.listMyDraftWikis;
    draftWikiAdapter.listMyDraftWikis = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ wikis: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
          approvedWikis: emptyDraftWikiListState,
          editingWikis: draftWikiListState,
          submittedWikis: emptyDraftWikiListState,
          unapprovedWikis: emptyDraftWikiListState,
          untranslatedWikis: emptyDraftWikiListState,
        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "削除" }));

    await waitFor(() =>
      expect(draftWikiAdapter.deleteDraftWiki).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki 下書きを削除できませんでした。",
        requestBody: {},
        wikiId: draftWiki.wikiIdentifier,
      }),
    );
    expect(await screen.findByText("編集中のWikiはありません")).toBeInTheDocument();
  });

  it("shows a retryable error when editing draft wiki deletion fails", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const draftWikiAdapter = createDraftWikiAdapter({
      deleteDraftWiki: vi.fn().mockRejectedValue(new Error("wiki delete failed")),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
          approvedWikis: emptyDraftWikiListState,
          editingWikis: draftWikiListState,
          submittedWikis: emptyDraftWikiListState,
          unapprovedWikis: emptyDraftWikiListState,
          untranslatedWikis: emptyDraftWikiListState,
        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "削除" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("wiki delete failed");
    expect(screen.getByRole("button", { name: "削除" })).toBeEnabled();
    expect(screen.getByText("編集中 Wiki")).toBeInTheDocument();
  });

  it("shows unapproved draft wikis only for principals with approve and reject policies", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          status: "under_review",
          name: "未承認 Wiki",
          imageIdentifier: null,
          imageUrl: null,
          imageAltText: null,
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiReviewPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiReviewPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "未承認のWiki" }));
    await waitFor(() =>
      expect(draftWikiAdapter.listManagedDraftWikis).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki 下書き一覧を読み込めませんでした。",
        cursor: null,
        perPage: 12,
        statuses: ["under_review"],
      }),
    );
    expect(await screen.findByRole("link", { name: "未承認 Wiki" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "未承認 Wiki" }).closest("article")?.getAttribute("style")).toContain(
      "--wiki-page-background-light",
    );
    expect(screen.getByRole("button", { name: "承認" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "却下" })).toBeInTheDocument();
  });

  it("approves an unapproved draft wiki and removes it from the list", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          status: "under_review",
          name: "未承認 Wiki",
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    const initialList = draftWikiAdapter.listManagedDraftWikis;
    draftWikiAdapter.listManagedDraftWikis = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ wikis: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiReviewPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiReviewPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "未承認のWiki" }));
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));

    await waitFor(() =>
      expect(draftWikiAdapter.approveDraftWiki).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki を承認できませんでした。",
        requestBody: {
          keywords: null,
          metaDescription: null,
          resourceType: "group",
          title: null,
        },
        wikiId: draftWiki.wikiIdentifier,
      }),
    );
    expect(await screen.findByText("未承認のWikiはありません")).toBeInTheDocument();
  });

  it("shows approved draft wikis only for principals with publish policies", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          status: "approved",
          name: "承認済み Wiki",
          imageIdentifier: null,
          imageUrl: null,
          imageAltText: null,
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiPublishPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiPublishPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "承認済みWiki" }));
    await waitFor(() =>
      expect(draftWikiAdapter.listManagedDraftWikis).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki 下書き一覧を読み込めませんでした。",
        cursor: null,
        perPage: 12,
        statuses: ["approved"],
      }),
    );
    expect(await screen.findByRole("link", { name: "承認済み Wiki" })).toBeInTheDocument();
	  expect(screen.getByRole("button", { name: "公開" })).toBeInTheDocument();
	  expect(screen.queryByRole("button", { name: "承認" })).not.toBeInTheDocument();
	  expect(screen.queryByRole("button", { name: "却下" })).not.toBeInTheDocument();
	});

  it.each([
    { name: "translation only", actor: wikiTranslatePrincipal, visible: true },
    { name: "publish only", actor: wikiPublishPrincipal, visible: false },
    { name: "no translation permission", actor: principal, visible: false },
    { name: "explicit translation denial", actor: {
      ...wikiTranslatePrincipal,
      policies: [...wikiTranslatePrincipal.policies, {
        ...wikiTranslatePrincipal.policies[0],
        statements: [{ effect: "deny", actions: ["TRANSLATE"], resourceTypes: ["GROUP"], condition: null }],
      }],
    }, visible: false },
  ])("controls the untranslated tab and direct URL for $name", async ({ actor, visible }) => {
    const props = {
      initialIdentity: identity,
      initialPrincipalState: { status: "available" as const, principal: actor },
      principalAdapter: createAdapter({ getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "available", principal: actor }) }),
      draftWikiAdapter: createDraftWikiAdapter(),
    };
    const view = renderWithQueryClient(<AdminClient {...props} />);
    expect(Boolean(screen.queryByRole("tab", { name: "未翻訳のWiki" }))).toBe(visible);
    expect(Boolean(screen.queryByRole("tab", { name: "承認済みWiki" }))).toBe(actor === wikiPublishPrincipal);
    view.unmount();
    const renderDirect = () => renderWithQueryClient(<AdminClient {...props} initialWikiTab="untranslatedWikis" />);
    if (visible) {
      renderDirect();
      expect(await screen.findByRole("tab", { name: "未翻訳のWiki" })).toHaveAttribute("aria-selected", "true");
    } else {
      expect(renderDirect).toThrow("redirect:/admin/wiki/editing");
    }
  });

  it("shows untranslated wikis after approved wikis and translates them", async () => {
    const listUntranslatedWikis = vi
      .fn()
      .mockResolvedValueOnce({
        wikis: [{
          wikiIdentifier: "aaaaaaaa-8888-8888-8888-888888888888",
          translationSetIdentifier: "99999999-9999-9999-9999-999999999999",
          slug: "gr-untranslated-wiki",
          language: "ja",
          resourceType: "group",
          version: 3,
          themeColor: null,
          imageIdentifier: null,
          imageUrl: null,
          imageAltText: null,
          name: "未翻訳 Wiki",
          normalizedName: "untranslated-wiki",
          publishedAt: "2026-05-10T00:00:00Z",
          updatedAt: "2026-05-11T00:00:00Z",
          agencyIdentifier: "agency-1",
        }],
        current_page: 1,
        last_page: 1,
        total: 1,
        per_page: 12,
      })
      .mockResolvedValueOnce({
        wikis: [],
        current_page: 1,
        last_page: 1,
        total: 0,
        per_page: 12,
      });
    const draftWikiAdapter = createDraftWikiAdapter({
      listUntranslatedWikis,
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiPublishAndTranslatePrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiPublishAndTranslatePrincipal,
          }),
        })}
      />,
    );

    expect((await screen.findAllByRole("tab")).map((tab) => tab.textContent)).toEqual([
      "編集中のWiki",
      "申請中のWiki",
      "承認済みWiki",
      "未翻訳のWiki",
    ]);
    fireEvent.click(screen.getByRole("tab", { name: "未翻訳のWiki" }));
    await waitFor(() =>
      expect(listUntranslatedWikis).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki 下書き一覧を読み込めませんでした。",
        order: "desc",
        page: 1,
        perPage: 12,
        sort: "updatedAt",
      }),
    );
    expect(await screen.findByRole("link", { name: "未翻訳 Wiki" })).toHaveAttribute(
      "href",
      "/wiki/ja/gr-untranslated-wiki",
    );
    expect(screen.getByRole("button", { name: "翻訳" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "翻訳" }));
    await waitFor(() =>
      expect(draftWikiAdapter.translateDraftWiki).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki を翻訳できませんでした。",
        requestBody: {
          agencyIdentifier: "agency-1",
          language: "ja",
          resourceType: "group",
        },
        wikiId: "aaaaaaaa-8888-8888-8888-888888888888",
      }),
    );
    await waitFor(() => expect(listUntranslatedWikis).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("未翻訳のWikiはありません")).toBeInTheDocument();
  });

  it.each(["next-generation", "same-version"] as const)("publishes an approved draft wiki using %s and removes it from the list", async (publishMethod) => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValueOnce({
        wikis: [{
          ...draftWiki,
          publishedWikiIdentifier: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          status: "approved",
          name: "承認済み Wiki",
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }).mockResolvedValue({ wikis: [], next_cursor: null, total: 0, per_page: 12 }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiPublishPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiPublishPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "承認済みWiki" }));
    fireEvent.click(await screen.findByRole("button", { name: "公開" }));
    expect(draftWikiAdapter.publishDraftWiki).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: /次世代として公開/ })).toBeChecked();
    if (publishMethod === "same-version") {
      fireEvent.click(screen.getByRole("radio", { name: /同じバージョンとして公開/ }));
    }
    fireEvent.click(screen.getByRole("button", { name: "選択した方法で公開" }));

    await waitFor(() =>
      expect(draftWikiAdapter.publishDraftWiki).toHaveBeenCalledWith({
        publishMethod,
        fallbackErrorMessage: "Wiki を公開できませんでした。",
        requestBody: {
          keywords: null,
          metaDescription: null,
          resourceType: "group",
          title: null,
        },
        wikiId: draftWiki.wikiIdentifier,
      }),
    );
    expect(await screen.findByText("承認済みWikiはありません")).toBeInTheDocument();
  });

  it.each(["ja", "en", "ko"] as const)("renders publication choices and explanations in %s", async (locale) => {
    const t = dictionaries[locale].admin;
    const adapter = createDraftWikiAdapter({ listManagedDraftWikis: vi.fn().mockResolvedValue({
      wikis: [{ ...draftWiki, status: "approved", publishedWikiIdentifier: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }],
      next_cursor: null, total: 1, per_page: 12,
    }) });
    renderWithQueryClient(<I18nProvider initialLocale={locale}><AdminClient
      draftImageAdapter={createDraftImageAdapter()} draftWikiAdapter={adapter} initialIdentity={identity}
      initialPrincipalState={{ status: "available", principal: wikiPublishPrincipal }} principalAdapter={createAdapter()} /></I18nProvider>);
    fireEvent.click(await screen.findByRole("tab", { name: t.approvedWikisTab }));
    fireEvent.click(await screen.findByRole("button", { name: t.publishDraftWiki }));
    const dialog = screen.getByRole("dialog", { name: t.wikiPublishMethod });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(within(dialog).getByRole("group", { name: t.wikiPublishMethod })).toBeInTheDocument();
    expect(screen.getByText(t.wikiPublishNextGenerationDescription)).toBeInTheDocument();
    expect(screen.getByText(t.wikiPublishSameVersionDescription)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.wikiPublishConfirm })).toBeInTheDocument();
  });

  it("restricts first publication and resets the method when opening another wiki or reopening", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [
          { ...draftWiki, status: "approved", name: "修正 Wiki", publishedWikiIdentifier: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
          { ...draftWiki, wikiIdentifier: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "approved", name: "初回 Wiki", publishedWikiIdentifier: null },
        ], next_cursor: null, total: 2, per_page: 12,
      }),
    });
    renderWithQueryClient(<AdminClient draftImageAdapter={createDraftImageAdapter()} draftWikiAdapter={draftWikiAdapter} initialIdentity={identity}
      initialPrincipalState={{ status: "available", principal: wikiPublishPrincipal }} principalAdapter={createAdapter()} />);
    fireEvent.click(await screen.findByRole("tab", { name: "承認済みWiki" }));
    fireEvent.click((await screen.findAllByRole("button", { name: "公開" }))[0]);
    fireEvent.click(screen.getByRole("radio", { name: /同じバージョンとして公開/ }));
    expect(screen.getByRole("radio", { name: /同じバージョンとして公開/ })).toBeChecked();
    fireEvent(screen.getByRole("dialog", { name: "公開方法" }), new Event("cancel", { cancelable: true }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "公開" })[0]);
    expect(screen.getByRole("radio", { name: /次世代として公開/ })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "公開" })[1]);
    expect(screen.getByRole("radio", { name: /次世代として公開/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /同じバージョンとして公開/ })).toBeDisabled();
    expect(screen.getByText("初回公開では「次世代として公開」を使用します。")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    fireEvent.click(screen.getAllByRole("button", { name: "公開" })[0]);
    expect(screen.getByRole("radio", { name: /次世代として公開/ })).toBeChecked();
    expect(draftWikiAdapter.publishDraftWiki).not.toHaveBeenCalled();
  });

  it.each(["next-generation", "same-version"] as const)("blocks duplicate publication and retains failed wiki for %s", async (publishMethod) => {
    const result = Promise.withResolvers<never>();
    const publishDraftWiki = vi.fn().mockReturnValueOnce(result.promise).mockResolvedValueOnce({});
    const draftWikiAdapter = createDraftWikiAdapter({
      publishDraftWiki,
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [
          { ...draftWiki, status: "approved", name: "修正 Wiki", publishedWikiIdentifier: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
          { ...draftWiki, wikiIdentifier: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "approved", name: "別 Wiki" },
        ], next_cursor: null, total: 2, per_page: 12,
      }),
    });
    renderWithQueryClient(<AdminClient draftImageAdapter={createDraftImageAdapter()} draftWikiAdapter={draftWikiAdapter} initialIdentity={identity}
      initialPrincipalState={{ status: "available", principal: wikiPublishPrincipal }} principalAdapter={createAdapter()} />);
    fireEvent.click(await screen.findByRole("tab", { name: "承認済みWiki" }));
    fireEvent.click((await screen.findAllByRole("button", { name: "公開" }))[0]);
    if (publishMethod === "same-version") fireEvent.click(screen.getByRole("radio", { name: /同じバージョンとして公開/ }));
    const confirm = screen.getByRole("button", { name: "選択した方法で公開" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(publishDraftWiki).toHaveBeenCalledTimes(1));
    expect(publishDraftWiki).toHaveBeenCalledWith(expect.objectContaining({ publishMethod }));
    expect(screen.getByRole("button", { name: "公開中" })).toBeDisabled();
    screen.getAllByRole("button", { name: "公開" }).forEach((button) => expect(button).toBeDisabled());
    expect(screen.getByRole("button", { name: "キャンセル" })).toBeDisabled();
    fireEvent(screen.getByRole("dialog", { name: "公開方法" }), new Event("cancel", { cancelable: true }));
    expect(screen.getByRole("dialog", { name: "公開方法" })).toBeInTheDocument();
    result.reject(new Error("公開の競合が発生しました"));
    expect(await within(screen.getByRole("dialog", { name: "公開方法" })).findByRole("alert")).toHaveTextContent("公開の競合が発生しました");
    expect(screen.getByRole("link", { name: "修正 Wiki" })).toBeInTheDocument();
    vi.mocked(draftWikiAdapter.listManagedDraftWikis).mockResolvedValue({
      wikis: [{ ...draftWiki, wikiIdentifier: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "approved", name: "別 Wiki" }],
      next_cursor: null, total: 1, per_page: 12,
    });
    fireEvent.click(screen.getByRole("button", { name: "選択した方法で公開" }));
    await waitFor(() => expect(publishDraftWiki).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("link", { name: "修正 Wiki" })).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "別 Wiki" })).toBeInTheDocument();
    expect(screen.queryByText("公開の競合が発生しました")).not.toBeInTheDocument();
  });

  it("opens a reject reason dialog before rejecting an unapproved draft wiki", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          status: "under_review",
          name: "未承認 Wiki",
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    const initialList = draftWikiAdapter.listManagedDraftWikis;
    draftWikiAdapter.listManagedDraftWikis = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ wikis: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiReviewPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiReviewPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "未承認のWiki" }));
    fireEvent.click(await screen.findByRole("button", { name: "却下" }));
    const dialog = await screen.findByRole("dialog", { name: "Wikiを却下" });

    expect(draftWikiAdapter.rejectDraftWiki).not.toHaveBeenCalled();
    expect(within(dialog).getByRole("button", { name: "却下理由を送信" })).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText("却下理由"), {
      target: { value: "  内容が不足しています。  " },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "却下理由を送信" }));

    await waitFor(() =>
      expect(draftWikiAdapter.rejectDraftWiki).toHaveBeenCalledWith({
        fallbackErrorMessage: "Wiki を却下できませんでした。",
        requestBody: {
          keywords: null,
          metaDescription: null,
          resourceType: "group",
          rejectionReason: "内容が不足しています。",
          title: null,
        },
        wikiId: draftWiki.wikiIdentifier,
      }),
    );
    expect(await screen.findByText("未承認のWikiはありません")).toBeInTheDocument();
  });



  it("shows rejection reason icon only for draft wikis with a non-empty reason", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listMyDraftWikis: vi.fn().mockResolvedValue({
        wikis: [
          {
            ...draftWiki,
            name: "却下理由あり Wiki",
            rejectionReason: "内容が不足しています。",
          },
          {
            ...draftWiki,
            wikiIdentifier: "99999999-8888-8888-8888-888888888888",
            name: "却下理由なし Wiki",
            rejectionReason: null,
          },
        ],
        next_cursor: null,
        total: 2,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{
          approvedWikis: emptyDraftWikiListState,
          editingWikis: {
            ...draftWikiListState,
            pageInfo: {
              next_cursor: null,
              total: 2,
            },
            wikis: [
              {
                ...draftWiki,
                name: "却下理由あり Wiki",
                rejectionReason: "内容が不足しています。",
              },
              {
                ...draftWiki,
                wikiIdentifier: "99999999-8888-8888-8888-888888888888",
                name: "却下理由なし Wiki",
                rejectionReason: null,
              },
            ],
          },
          submittedWikis: emptyDraftWikiListState,
          unapprovedWikis: emptyDraftWikiListState,
          untranslatedWikis: emptyDraftWikiListState,
        }}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    expect(await screen.findByRole("link", { name: "却下理由あり Wiki" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "却下理由なし Wiki" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "却下理由を表示" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "却下理由を表示" }));
    const dialog = await screen.findByRole("dialog", { name: "却下理由" });

    expect(within(dialog).getByText("内容が不足しています。")).toBeInTheDocument();
  });

  it("links an unapproved draft wiki with a published wiki to the diff page", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          publishedWikiIdentifier: "published-wiki-1",
          status: "under_review",
          name: "未承認 Wiki",
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiReviewPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiReviewPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "未承認のWiki" }));

    expect(await screen.findByRole("link", { name: "差分を確認" })).toHaveAttribute(
      "href",
      "/wiki/diff/88888888-8888-8888-8888-888888888888?resourceType=group",
    );
  });

  it("disables the diff action for an unapproved draft wiki without a published wiki", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          publishedWikiIdentifier: null,
          status: "under_review",
          name: "新規 Wiki",
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiReviewPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiReviewPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "未承認のWiki" }));

    expect(await screen.findByRole("button", { name: "差分を確認" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "差分を確認" })).not.toBeInTheDocument();
  });

  it("shows a retryable error when draft wiki review fails", async () => {
    const draftWikiAdapter = createDraftWikiAdapter({
      approveDraftWiki: vi.fn().mockRejectedValue(new Error("wiki approve failed")),
      listManagedDraftWikis: vi.fn().mockResolvedValue({
        wikis: [{
          ...draftWiki,
          status: "under_review",
          name: "未承認 Wiki",
        }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={draftWikiAdapter}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: wikiReviewPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: wikiReviewPrincipal,
          }),
        })}
      />,
    );

    fireEvent.click(await screen.findByRole("tab", { name: "未承認のWiki" }));
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("wiki approve failed");
    expect(screen.getByRole("button", { name: "承認" })).toBeEnabled();
  });

  it("does not link dangerous draft image source URLs", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      listDraftImages: vi.fn().mockResolvedValue({
        images: [{ ...draftImage, sourceUrl: "javascript:alert(1)" }],
        next_cursor: null,
        total: 1,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    expect(await screen.findByText("k-pool archive")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "k-pool archive" })).not.toBeInTheDocument();
  });

  it("keeps loading available after approving every displayed draft image", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      listDraftImages: vi.fn()
        .mockResolvedValueOnce({ images: [draftImage], next_cursor: "after-image", total: 2, per_page: 12 })
        .mockResolvedValueOnce({ images: [], next_cursor: "after-image", total: 1, per_page: 12 })
        .mockResolvedValueOnce({ images: [{ ...draftImage, imageIdentifier: "77777777-7777-4777-8777-777777777777" }], next_cursor: null, total: 1, per_page: 12 }),
    });
    renderWithQueryClient(
      <AdminClient draftImageAdapter={draftImageAdapter} draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity} initialPrincipalState={{ status: "available", principal }} principalAdapter={createAdapter()} />,
    );
    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));
    await screen.findByRole("button", { name: "さらに読み込む" });
    expect(screen.queryByRole("button", { name: "承認" })).not.toBeInTheDocument();
    expect(screen.queryByText("未承認の画像はありません")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "さらに読み込む" }));
    expect(await screen.findByRole("button", { name: "承認" })).toBeInTheDocument();
    expect(draftImageAdapter.listDraftImages).toHaveBeenLastCalledWith({
      cursor: "after-image", perPage: 12, status: "under_review", fallbackErrorMessage: "未承認の画像一覧を読み込めませんでした。",
    });
  });

  it("keeps loading available after deleting every displayed draft wiki", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const draftWikiAdapter = createDraftWikiAdapter({
      listMyDraftWikis: vi.fn()
        .mockResolvedValueOnce({ wikis: [draftWiki], next_cursor: "after-wiki", total: 2, per_page: 12 })
        .mockResolvedValueOnce({ wikis: [], next_cursor: "after-wiki", total: 1, per_page: 12 })
        .mockResolvedValueOnce({ wikis: [{ ...draftWiki, name: "Next Wiki", wikiIdentifier: "77777777-7777-4777-8777-777777777777" }], next_cursor: null, total: 1, per_page: 12 }),
    });
    renderWithQueryClient(
      <AdminClient draftImageAdapter={createDraftImageAdapter()} draftWikiAdapter={draftWikiAdapter}
        initialDraftWikis={{ ...emptyDraftWikiLists, editingWikis: { ...draftWikiListState, pageInfo: { next_cursor: "after-wiki", total: 2 } } }}
        initialIdentity={identity} initialPrincipalState={{ status: "available", principal }} principalAdapter={createAdapter()} />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "削除" }));
    await waitFor(() => expect(draftWikiAdapter.listMyDraftWikis).toHaveBeenCalledTimes(2));
    await screen.findByRole("button", { name: "さらに読み込む" });
    expect(screen.queryByRole("button", { name: "削除" })).not.toBeInTheDocument();
    expect(screen.queryByText("編集中のWikiはありません")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "さらに読み込む" }));
    expect(await screen.findByRole("link", { name: "Next Wiki" })).toBeInTheDocument();
    expect(draftWikiAdapter.listMyDraftWikis).toHaveBeenLastCalledWith({
      cursor: "after-wiki", perPage: 12, statuses: ["pending", "rejected"], fallbackErrorMessage: "Wiki 下書き一覧を読み込めませんでした。",
    });
  });

  it("approves a draft image and removes it from the list", async () => {
    const draftImageAdapter = createDraftImageAdapter();

    const initialList = draftImageAdapter.listDraftImages;
    draftImageAdapter.listDraftImages = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ images: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));

    await waitFor(() =>
      expect(draftImageAdapter.approveDraftImage).toHaveBeenCalledWith({
        fallbackErrorMessage: "画像を承認できませんでした。",
        imageIdentifier: draftImage.imageIdentifier,
      }),
    );
    expect(await screen.findByText("未承認の画像はありません")).toBeInTheDocument();
  });

  it("rejects a draft image and removes it from the list", async () => {
    const draftImageAdapter = createDraftImageAdapter();

    const initialList = draftImageAdapter.listDraftImages;
    draftImageAdapter.listDraftImages = vi.fn()
      .mockImplementationOnce(initialList)
      .mockResolvedValue({ images: [], next_cursor: null, current_page: 1, last_page: 1, total: 0, per_page: 12 });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    fireEvent.click(await screen.findByRole("button", { name: "却下" }));

    await waitFor(() =>
      expect(draftImageAdapter.rejectDraftImage).toHaveBeenCalledWith({
        fallbackErrorMessage: "画像を却下できませんでした。",
        imageIdentifier: draftImage.imageIdentifier,
      }),
    );
    expect(await screen.findByText("未承認の画像はありません")).toBeInTheDocument();
  });

  it("shows a retryable error when draft image review fails", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      approveDraftImage: vi.fn().mockRejectedValue(new Error("approve failed")),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    fireEvent.click(await screen.findByRole("button", { name: "承認" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("approve failed");
    expect(screen.getByRole("button", { name: "承認" })).toBeEnabled();
  });

  it("shows a retryable error when draft image reject fails", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      rejectDraftImage: vi.fn().mockRejectedValue(new Error("reject failed")),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    fireEvent.click(await screen.findByRole("button", { name: "却下" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("reject failed");
    expect(screen.getByRole("button", { name: "却下" })).toBeEnabled();
  });

  it("does not show draft image tabs when policies do not allow image review", async () => {
    const basicPrincipal = {
      ...principal,
      policies: [
        {
          policyIdentifier: "77777777-7777-7777-7777-777777777777",
          name: "BASIC_EDITING",
          isSystemPolicy: true,
          statements: [
            {
              effect: "allow",
              actions: ["CREATE", "EDIT", "SUBMIT"],
              resourceTypes: ["WIKI"],
              condition: null,
            },
          ],
        },
      ],
    };

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal: basicPrincipal }}
        principalAdapter={createAdapter({
          getCurrentPrincipal: vi.fn().mockResolvedValue({
            status: "available",
            principal: basicPrincipal,
          }),
        })}
      />,
    );

    expect(await screen.findByRole("tab", { name: "編集中のWiki" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "申請中のWiki" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "未承認のWiki" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "承認済みWiki" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "未承認の画像" })).not.toBeInTheDocument();
  });

  it("shows the empty state when under review draft images are empty", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      listDraftImages: vi.fn().mockResolvedValue({
        images: [],
        next_cursor: null,
        total: 0,
        per_page: 12,
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    expect(await screen.findByText("未承認の画像はありません")).toBeInTheDocument();
  });

  it("shows the draft image load error state", async () => {
    const draftImageAdapter = createDraftImageAdapter({
      listDraftImages: vi.fn().mockRejectedValue(new Error("draft image failure")),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={draftImageAdapter}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "available", principal }}
        principalAdapter={createAdapter()}
      />,
    );

    fireEvent.click(await screen.findByRole("link", { name: "画像" }));
    fireEvent.click(await screen.findByRole("tab", { name: "未承認の画像" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("draft image failure");
    expect(screen.getByRole("button", { name: "再読み込み" })).toBeInTheDocument();
  });

  it("shows the activation guide when the current principal is missing", async () => {
    const adapter = createAdapter({
      getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "missing" }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "missing" }}
        principalAdapter={adapter}
      />,
    );

    expect(
      await screen.findByRole("heading", { name: "Wiki collaborator を有効化" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(dictionaries.ja.admin.wikiMissingMessage),
    ).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "未承認の画像" })).not.toBeInTheDocument();
  });

  it("creates a principal and updates the page immediately", async () => {
    const adapter = createAdapter({
      getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "available", principal }),
      createPrincipal: vi.fn().mockResolvedValue({ status: "available" }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "missing" }}
        principalAdapter={adapter}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Wiki collaborator を有効化" }));

    await waitFor(() =>
      expect(adapter.createPrincipal).toHaveBeenCalledWith({
        identityIdentifier: "11111111-1111-1111-1111-111111111111",
        accountIdentifier: "22222222-2222-2222-2222-222222222222",
      }),
    );
    expect(adapter.getCurrentPrincipal).toHaveBeenCalled();
    expect(await screen.findByRole("tab", { name: "編集中のWiki" })).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "画像" })).toBeInTheDocument();
  });

  it("returns to the original edit page after creating a principal when returnTo is provided", async () => {
    const adapter = createAdapter({
      getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "available", principal }),
      createPrincipal: vi.fn().mockResolvedValue({ status: "available" }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{ status: "missing" }}
        principalAdapter={adapter}
        returnTo="/ja/wiki/gr-review-wiki/edit"
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Wiki collaborator を有効化" }));

    await waitFor(() =>
      expect(navigationMocks.push).toHaveBeenCalledWith("/ja/wiki/gr-review-wiki/edit"),
    );
  });

  it("shows a retry path when the principal lookup fails", async () => {
    const adapter = createAdapter({
      getCurrentPrincipal: vi.fn().mockResolvedValue({
        status: "error",
        message: "Wiki principal request failed with status 500.",
      }),
    });

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identity}
        initialPrincipalState={{
          status: "error",
          message: "Wiki principal request failed with status 500.",
        }}
        principalAdapter={adapter}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Wiki principal request failed with status 500.",
    );
    expect(screen.getByRole("button", { name: "再読み込み" })).toBeInTheDocument();
  });

  it("does not submit principal creation when accountId remains unavailable", async () => {
    const adapter = createAdapter({
      getCurrentPrincipal: vi.fn().mockResolvedValue({ status: "missing" }),
    });
    const identityWithoutAccount = {
      identityIdentifier: "11111111-1111-1111-1111-111111111111",
      identityName: "member",
      email: "member@example.com",
      language: "ja",
      account: { status: "active" },
    };
    vi.mocked(fetchCurrentAuthenticatedIdentity).mockResolvedValue(identityWithoutAccount);

    renderWithQueryClient(
      <AdminClient
        draftImageAdapter={createDraftImageAdapter()}
        draftWikiAdapter={createDraftWikiAdapter()}
        initialIdentity={identityWithoutAccount}
        initialPrincipalState={{ status: "missing" }}
        principalAdapter={adapter}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Wiki collaborator を有効化" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "principal 作成に必要な accountId を取得できません。",
    );
    expect(adapter.createPrincipal).not.toHaveBeenCalled();
  });
});
