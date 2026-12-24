import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { getAdvertisementApiBaseUrl, groupsSchema, membersSchema, advertisementUnavailable } from "@/gateways/advertisement/advertisementPrincipal";
import { getCsrfForwardHeaders } from "@/gateways/support/csrfForwardHeaders";
import { readApiErrorBody } from "@/gateways/support/apiError";
import { advertisementValidationErrorSchema } from "@/gateways/advertisement/advertisements";
export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const validateSession = (request: NextRequest, mutation = false) => {
  if (!request.headers.get("cookie")) return json({ message: advertisementUnavailable }, 401);
  if (mutation) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    const expected = host ? `${request.nextUrl.protocol}//${host}` : request.nextUrl.origin;
    if ((origin && origin !== expected) || request.headers.get("sec-fetch-site") === "cross-site") return json({ message: advertisementUnavailable }, 403);
    if (!request.headers.get("x-xsrf-token")) return json({ message: advertisementUnavailable }, 419);
  }
  return null;
};
export const forwardedHeaders = (request: NextRequest): Record<string, string> => ({
  Accept: "application/json", Cookie: request.headers.get("cookie") ?? "",
  ...(request.headers.get("accept-language") ? { "Accept-Language": request.headers.get("accept-language")! } : {}),
  ...getCsrfForwardHeaders(request.headers),
});
export const withCookies = (response: NextResponse, upstream: Response) => {
  for (const cookie of upstream.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  return response;
};
export const forwardAdvertisement = async (request: NextRequest, path: string, schema: z.ZodType, method: "GET" | "POST" | "PATCH" | "DELETE" = "GET", body?: unknown, { includeValidationErrors = false } = {}) => {
  const rejected = validateSession(request, method !== "GET");
  if (rejected) return rejected;
  const base = getAdvertisementApiBaseUrl();
  if (!base) return json({ message: advertisementUnavailable }, 503);
  try {
    const upstream = await fetch(`${base}${path}`, { method, headers: { ...forwardedHeaders(request), ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store", redirect: "manual" });
    if (method === "DELETE" && upstream.status === 204) return withCookies(new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } }), upstream);
    const payload = await readApiErrorBody(upstream);
    if (!upstream.ok) {
      if (includeValidationErrors && upstream.status === 422) {
        const validation = advertisementValidationErrorSchema.safeParse(payload);
        if (validation.success && (validation.data.detail || validation.data.errors)) {
          return withCookies(json(validation.data, upstream.status), upstream);
        }
      }
      // Only machine-readable, public conflicts survive this boundary. No debug message/trace.
      const code = payload && typeof payload === "object" && "code" in payload && ["last_active_manager", "principal_status_change_forbidden"].includes(String(payload.code)) ? payload.code : undefined;
      return withCookies(json({ message: advertisementUnavailable, ...(code ? { code } : {}) }, upstream.status >= 400 ? upstream.status : 502), upstream);
    }
    if (method === "DELETE") return withCookies(json({ message: advertisementUnavailable }, 502), upstream);
    const parsed = schema.safeParse(payload);
    return withCookies(parsed.success ? json(parsed.data, upstream.status) : json({ message: advertisementUnavailable }, 502), upstream);
  } catch {
    return json({ message: advertisementUnavailable }, 502);
  }
};
/** Effective Account is derived by the backend. Never forward selection query parameters. */
export const loadGroupList = async (baseUrl: string, headers: Record<string, string>, capture: (response: Response) => void) => {
  const groups = await fetch(`${baseUrl}/principal-groups`, { method: "GET", headers: { ...headers }, cache: "no-store", redirect: "manual" });
  capture(groups);
  if (!groups.ok) throw groups;
  const groupData = groupsSchema.safeParse(await groups.json());
  if (!groupData.success) throw groupData.error;
  const members = await fetch(`${baseUrl}/members`, { method: "GET", headers: { ...headers }, cache: "no-store", redirect: "manual" });
  capture(members);
  if (!members.ok) throw members;
  const memberData = membersSchema.safeParse(await members.json());
  if (!memberData.success) throw memberData.error;
  return { groups: groupData.data.principalGroups, users: memberData.data.members };
};
