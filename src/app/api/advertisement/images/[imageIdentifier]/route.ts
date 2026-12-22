import { NextResponse, type NextRequest } from "next/server";
import { advertisementApiTypes } from "@kpool/types";
import { advertisementUnavailable, getAdvertisementApiBaseUrl } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardedHeaders, json, validateSession, withCookies } from "../../routeSupport";

export async function DELETE(request: NextRequest, context: { params: Promise<{ imageIdentifier: string }> }) {
  const rejected = validateSession(request, true);
  if (rejected) return rejected;
  const { imageIdentifier } = await context.params;
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(imageIdentifier).success) return json({ message: advertisementUnavailable }, 404);
  const base = getAdvertisementApiBaseUrl();
  if (!base) return json({ message: advertisementUnavailable }, 503);
  try {
    const upstream = await fetch(`${base}/images/${imageIdentifier}`, { method: "DELETE", headers: forwardedHeaders(request), cache: "no-store", redirect: "manual" });
    return withCookies(upstream.status === 204
      ? new NextResponse(null, { status: 204, headers: { "Cache-Control": "private, no-store" } })
      : json({ message: advertisementUnavailable }, upstream.status >= 400 ? upstream.status : 502), upstream);
  } catch { return json({ message: advertisementUnavailable }, 502); }
}

export async function GET(request: NextRequest, context: { params: Promise<{ imageIdentifier: string }> }) {
  const rejected = validateSession(request);
  if (rejected) return rejected;
  const { imageIdentifier } = await context.params;
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(imageIdentifier).success) return json({ message: advertisementUnavailable }, 404);
  const base = getAdvertisementApiBaseUrl();
  if (!base) return json({ message: advertisementUnavailable }, 503);
  try {
    const upstream = await fetch(`${base}/images/${imageIdentifier}`, { headers: forwardedHeaders(request), cache: "no-store", redirect: "manual" });
    if (!upstream.ok) return withCookies(json({ message: advertisementUnavailable }, upstream.status >= 400 ? upstream.status : 502), upstream);
    if (upstream.headers.get("content-type")?.split(";")[0] !== "image/webp") return withCookies(json({ message: advertisementUnavailable }, 502), upstream);
    return withCookies(new NextResponse(upstream.body, { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } }), upstream);
  } catch { return json({ message: advertisementUnavailable }, 502); }
}
