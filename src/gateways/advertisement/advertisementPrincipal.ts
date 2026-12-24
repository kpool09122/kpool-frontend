import { advertisementApiTypes } from "@kpool/types";
import { z } from "zod";
import { browserApiFetch } from "@/gateways/support/browserApiFetch";
import { principalGroupApiError, savePrincipalGroupRequest } from "@/gateways/support/principalGroupSave";
import { readApiErrorBody } from "@/gateways/support/apiError";

// Older Advertisement API deployments omit the count.
export const principalSchema = advertisementApiTypes.schemas.PrincipalSnapshot.partial({ accountPrincipalCount: true });
export const createdPrincipalSchema = advertisementApiTypes.schemas.PrincipalSummary;
export const groupsSchema = z.object({ principalGroups: z.array(advertisementApiTypes.schemas.PrincipalGroup) });
export const membersSchema = z.object({ members: z.array(advertisementApiTypes.schemas.PrincipalGroupMember) });
export const groupListSchema = z.object({ groups: z.array(advertisementApiTypes.schemas.PrincipalGroup), users: z.array(advertisementApiTypes.schemas.PrincipalGroupMember) });
export const updateRequestSchema = advertisementApiTypes.schemas.UpdatePrincipalGroupMembersRequest;
export const updateResponseSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "patch" && endpoint.path === "/principal-groups/members")!.response;
export type AdvertisementPrincipal = z.infer<typeof principalSchema>;
export type AdvertisementGroup = z.infer<typeof advertisementApiTypes.schemas.PrincipalGroup>;
export type AdvertisementMember = z.infer<typeof advertisementApiTypes.schemas.PrincipalGroupMember>;
export type AdvertisementState = { status: "missing" } | { status: "available"; principal: AdvertisementPrincipal } | { status: "error"; httpStatus?: number };
export const advertisementUnavailable = "Advertisement is temporarily unavailable.";
export const getAdvertisementApiBaseUrl = () => {
  const base = process.env.KPOOL_ADVERTISEMENT_API_BASE_URL?.replace(/\/+$/, "");
  return base ? base.endsWith("/api/v1/advertisement") ? base : `${base}/api/v1/advertisement` : null;
};

export const hasAdvertisementPermission = (principal: AdvertisementPrincipal, accountIdentifier: string, action: "principal_group_manage" | "image_read" | "image_upload" | "image_delete" | "advertisement_read" | "advertisement_create" | "advertisement_update" | "advertisement_delete", resource: "principal_group" | "image" | "advertisement") => {
  const matches = principal.policies.flatMap(policy => policy.statements).filter(statement => {
    if (!statement.actions.includes(action) || !statement.resourceTypes.includes(resource)) return false;
    return (statement.condition?.clauses ?? []).every(clause => {
      if (clause.field !== "resource:accountId") return false;
      // Match the backend's strict scalar equality versus collection membership.
      if (clause.operator === "eq") return clause.value === accountIdentifier;
      if (clause.operator === "ne") return clause.value !== accountIdentifier;
      const values = Array.isArray(clause.value) ? clause.value : [clause.value];
      return clause.operator === "in" ? values.includes(accountIdentifier) : !values.includes(accountIdentifier);
    });
  });
  return principal.status === "active" && matches.some(statement => statement.effect === "allow") && !matches.some(statement => statement.effect === "deny");
};

export const canManageAdvertisement = (principal: AdvertisementPrincipal, accountIdentifier: string) => hasAdvertisementPermission(principal, accountIdentifier, "principal_group_manage", "principal_group");

export const getAdvertisementPrincipal = async ({ fetchAdapter = browserApiFetch, signal }: { fetchAdapter?: typeof fetch; signal?: AbortSignal } = {}): Promise<AdvertisementState> => {
  try {
    const response = await fetchAdapter("/api/advertisement/principal/me", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal });
    if (response.status === 404) return { status: "missing" };
    if (!response.ok) return { status: "error", httpStatus: response.status };
    const parsed = principalSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { status: "available", principal: parsed.data } : { status: "error" };
  } catch {
    return { status: "error" };
  }
};
export const activateAdvertisement = async ({ fetchAdapter = browserApiFetch }: { fetchAdapter?: typeof fetch } = {}) => {
  try {
    const response = await fetchAdapter("/api/advertisement/activation", { method: "POST", credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) return { ok: false as const, status: response.status };
    const parsed = createdPrincipalSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { ok: true as const } : { ok: false as const, status: 502 };
  } catch {
    return { ok: false as const, status: 502 };
  }
};
export const fetchAdvertisementGroups = async ({ fallback, fetchAdapter = browserApiFetch }: { fallback: string; fetchAdapter?: typeof fetch }) => {
  const response = await fetchAdapter("/api/advertisement/principal-groups", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
  const body = await readApiErrorBody(response);
  if (!response.ok) throw principalGroupApiError(response.status, body, fallback);
  // BFF supplies authoritative groups plus the separately queried member candidates.
  const parsed = groupListSchema.safeParse(body);
  if (!parsed.success) throw principalGroupApiError(502, null, fallback);
  return parsed.data;
};
export const saveAdvertisementGroups = (body: z.infer<typeof updateRequestSchema>, fallback: string) => savePrincipalGroupRequest({ url: "/api/advertisement/principal-groups/members", body, dataSchema: groupListSchema, fallback });
