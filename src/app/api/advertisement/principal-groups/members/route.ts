import type { NextRequest } from "next/server";
import { getAdvertisementApiBaseUrl, advertisementUnavailable, updateRequestSchema, updateResponseSchema } from "@/gateways/advertisement/advertisementPrincipal";
import { savePrincipalGroups } from "../../../principalGroupSave";
import { loadGroupList, validateSession } from "../../routeSupport";
export async function PATCH(request: NextRequest) {
  const rejected = validateSession(request, true);
  if (rejected) return rejected;
  const baseUrl = getAdvertisementApiBaseUrl();
  return savePrincipalGroups(request, {
    baseUrl, requestSchema: updateRequestSchema, responseSchema: updateResponseSchema, unavailable: advertisementUnavailable,
    refresh: (_body, headers, capture) => loadGroupList(baseUrl!, headers, capture),
  });
}
