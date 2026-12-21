import type { WikiDraftImageStatus } from "@kpool/wiki";

import type { WikiDraftWikiStatus } from "@/gateways/wiki/draftWiki";

type WikiDraftWikiListScope = "managed" | "my";

export const adminQueryKeys = {
  advertisement: {
    images: (scope: string) => ["admin", "advertisement", "images", scope] as const,
    principal: (account: string | null, actor: string, session: number) => ["admin", "advertisement", "principal", account, actor, session] as const,
    groups: (account: string | null, actor: string, session: number) => ["admin", "advertisement", "groups", account, actor, session] as const,
  },
  monetization: {
    principal: (account: string | null, actor: string, session: number) => ["admin", "monetization", "principal", account, actor, session] as const,
    groups: (account: string | null, actor: string, session: number) => ["admin", "monetization", "groups", account, actor, session] as const,
  },
  siteManagement: {
    announcements: (scope: string) => ["admin", "siteManagement", "announcements", scope] as const,
    principalGroups: (accountIdentifier: string | null, actorIdentifier: string | null) => ["admin", "siteManagement", "principalGroups", accountIdentifier, actorIdentifier] as const,
  },
  all: ["admin"] as const,
  account: {
    all: () => [...adminQueryKeys.all, "account"] as const,
    profile: (accountIdentifier: string | null) => [
      ...adminQueryKeys.account.all(),
      "profile",
      accountIdentifier ?? "unavailable",
    ] as const,
    latestCategoryChangeRequest: (accountIdentifier: string | null) => [...adminQueryKeys.account.all(), "latestCategoryChangeRequest", accountIdentifier ?? "unavailable"] as const,
    documents: (accountIdentifier: string | null) => [
      ...adminQueryKeys.account.all(),
      "documents",
      accountIdentifier ?? "unavailable",
    ] as const,
    principalGroups: () => [
      ...adminQueryKeys.account.all(),
      "principalGroups",
    ] as const,
    affiliations: ({
      onlyWithoutPendingOrApprovedDelegation,
      status,
      viewerRole,
    }: {
      onlyWithoutPendingOrApprovedDelegation?: boolean;
      status: string;
      viewerRole?: "approver" | "requester";
    }) => [
      ...adminQueryKeys.account.all(),
      "affiliations",
      status,
      viewerRole ?? null,
      onlyWithoutPendingOrApprovedDelegation ?? false,
    ] as const,
    delegations: {
      all: () => [
        ...adminQueryKeys.account.all(),
        "delegations",
      ] as const,
      list: ({
        status,
        viewerRole,
      }: {
        status: string;
        viewerRole?: "approver" | "requester";
      }) => [
        ...adminQueryKeys.account.delegations.all(),
        status,
        viewerRole ?? null,
      ] as const,
    },
  },
  draftImages: {
    all: () => [...adminQueryKeys.all, "draftImages"] as const,
    list: ({
      identityIdentifier,
      status,
      wikiIdentifier,
    }: {
      identityIdentifier: string | null;
      status: WikiDraftImageStatus;
      wikiIdentifier?: string;
    }) => [
      ...adminQueryKeys.draftImages.all(),
      "list",
      identityIdentifier ?? "guest",
      status,
      wikiIdentifier ?? null,
    ] as const,
    page: ({
      identityIdentifier,
      page,
      status,
      wikiIdentifier,
    }: {
      identityIdentifier: string | null;
      page: number;
      status: WikiDraftImageStatus;
      wikiIdentifier?: string;
    }) => [...adminQueryKeys.draftImages.list({
      identityIdentifier,
      status,
      wikiIdentifier,
    }), page] as const,
  },
  officialCertifications: {
    all: () => [...adminQueryKeys.all, "officialCertifications"] as const,
    list: ({
      identityIdentifier,
      status,
    }: {
      identityIdentifier: string | null;
      status: "pending" | "approved";
    }) => [
      ...adminQueryKeys.officialCertifications.all(),
      "list",
      identityIdentifier ?? "guest",
      status,
    ] as const,
    page: ({
      identityIdentifier,
      page,
      status,
    }: {
      identityIdentifier: string | null;
      page: number;
      status: "pending" | "approved";
    }) => [...adminQueryKeys.officialCertifications.list({
      identityIdentifier,
      status,
    }), page] as const,
    myList: ({ identityIdentifier, status }: { identityIdentifier: string | null; status?: "pending" | "approved" }) => [
      ...adminQueryKeys.officialCertifications.all(),
      "myList",
      identityIdentifier ?? "guest",
      status ?? "all",
    ] as const,
    ownedWikis: (identityIdentifier: string | null) => [
      ...adminQueryKeys.officialCertifications.all(),
      "ownedWikis",
      identityIdentifier ?? "guest",
    ] as const,
    relatedWikis: ({
      identityIdentifier,
      resourceType,
      translationSetIdentifier,
    }: {
      identityIdentifier: string | null;
      resourceType: string | null;
      translationSetIdentifier: string | null;
    }) => [
      ...adminQueryKeys.officialCertifications.all(),
      "relatedWikis",
      identityIdentifier ?? "guest",
      resourceType ?? "unknown",
      translationSetIdentifier ?? "unknown",
    ] as const,
  },
  imageDeletionRequests: {
    all: () => [...adminQueryKeys.all, "imageDeletionRequests"] as const,
    list: ({
      identityIdentifier,
    }: {
      identityIdentifier: string | null;
    }) => [
      ...adminQueryKeys.imageDeletionRequests.all(),
      "list",
      identityIdentifier ?? "guest",
    ] as const,
    page: ({
      identityIdentifier,
      page,
    }: {
      identityIdentifier: string | null;
      page: number;
    }) => [...adminQueryKeys.imageDeletionRequests.list({ identityIdentifier }), page] as const,
  },
  draftWikis: {
    all: () => [...adminQueryKeys.all, "draftWikis"] as const,
    list: ({
      identityIdentifier,
      scope,
      statuses,
    }: {
      identityIdentifier: string | null;
      scope?: WikiDraftWikiListScope;
      statuses?: WikiDraftWikiStatus[];
    }) => [
      ...adminQueryKeys.draftWikis.all(),
      "list",
      identityIdentifier ?? "guest",
      statuses ?? null,
      scope ?? null,
    ] as const,
    page: ({
      identityIdentifier,
      page,
      scope,
      statuses,
    }: {
      identityIdentifier: string | null;
      page: number;
      scope?: WikiDraftWikiListScope;
      statuses?: WikiDraftWikiStatus[];
    }) => [...adminQueryKeys.draftWikis.list({
      identityIdentifier,
      scope,
      statuses,
    }), page] as const,
  },
  principalGroupManagement: {
    current: (accountIdentifier: string | null) => [
      ...adminQueryKeys.all,
      "wikiPrincipalGroups",
      accountIdentifier ?? "unavailable",
    ] as const,
  },
  principal: {
    current: (identityIdentifier: string | null, accountIdentifier: string | null) => [
      ...adminQueryKeys.all,
      "wikiPrincipal",
      identityIdentifier ?? "guest",
      accountIdentifier ?? "unavailable",
      "current",
    ] as const,
  },
};
