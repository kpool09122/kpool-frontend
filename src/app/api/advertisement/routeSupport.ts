import { NextResponse, type NextRequest } from "next/server";
import type { z } from "zod";
import { getAdvertisementApiBaseUrl, advertisementUnavailable } from "@/gateways/advertisement/advertisementPrincipal";
import { getCsrfForwardHeaders } from "@/gateways/support/csrfForwardHeaders";
import { readApiErrorBody } from "@/gateways/support/apiError";

const json = (body: unknown, status: number) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const error = (status: number) => json({ message: advertisementUnavailable }, status);
const withCookies = (response: NextResponse, upstream: Response) => {
  for (const cookie of upstream.headers.getSetCookie()) response.headers.append("Set-Cookie", cookie);
  return response;
};
export const forwardAdvertisement = async (request: NextRequest, path: string, schema: z.ZodType, method: "GET" | "POST" = "GET") => {
  if (!request.headers.get("cookie")) return error(401);
  if (method === "POST") {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    const expected = host ? `${request.nextUrl.protocol}//${host}` : request.nextUrl.origin;
    if ((origin && origin !== expected) || request.headers.get("sec-fetch-site") === "cross-site") return error(403);
    if (!request.headers.get("x-xsrf-token")) return error(419);
  }
  const base = getAdvertisementApiBaseUrl();
  if (!base) return error(503);
  try {
    // Effective account and original identity are resolved by the backend, never by caller input.
    const upstream = await fetch(`${base}${path}`, { method, headers: {
      Accept: "application/json", Cookie: request.headers.get("cookie") ?? "",
      ...(request.headers.get("accept-language") ? { "Accept-Language": request.headers.get("accept-language")! } : {}),
      ...getCsrfForwardHeaders(request.headers),
    }, cache: "no-store", redirect: "manual" });
    const payload = await readApiErrorBody(upstream);
    if (!upstream.ok) return withCookies(error(upstream.status >= 400 ? upstream.status : 502), upstream);
    const parsed = schema.safeParse(payload);
    return withCookies(parsed.success ? json(parsed.data, upstream.status) : error(502), upstream);
  } catch { return error(502); }
};
