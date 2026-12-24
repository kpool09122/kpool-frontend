import { z } from "zod";
import type { NextRequest } from "next/server";
import { advertisementApiTypes } from "@kpool/types";
import { advertisementDetailSchema, advertisementUpdateSchema, advertisementUpdatedSchema } from "@/gateways/advertisement/advertisements";
import { advertisementUnavailable } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardAdvertisement, json, validateSession } from "../../routeSupport";
export async function GET(request: NextRequest, { params }: { params: Promise<{ identifier: string }> }) {
  const rejected = validateSession(request); if (rejected) return rejected;
  const { identifier } = await params;
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(identifier).success) return json({ message: advertisementUnavailable }, 404);
  return forwardAdvertisement(request, `/advertisements/${identifier}`, advertisementDetailSchema);
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ identifier: string }> }) {
  const rejected = validateSession(request, true); if (rejected) return rejected;
  const { identifier } = await params;
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(identifier).success) return json({ message: advertisementUnavailable }, 404);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return json({ message: advertisementUnavailable }, 415);
  try {
    const reader = request.body?.getReader(); if (!reader) return json({ message: advertisementUnavailable }, 422);
    let bytes = 0, text = ""; const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      bytes += value.byteLength; if (bytes > 16384) { await reader.cancel(); return json({ message: advertisementUnavailable }, 413); }
      text += decoder.decode(value, { stream: true });
    }
    const parsed = advertisementUpdateSchema.safeParse(JSON.parse(text + decoder.decode()));
    if (!parsed.success) return json({ message: advertisementUnavailable }, 422);
    return forwardAdvertisement(request, `/advertisements/${identifier}`, advertisementUpdatedSchema, "PATCH", parsed.data, { includeValidationErrors: true });
  } catch { return json({ message: advertisementUnavailable }, 422); }
}

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ identifier: string }> }) {
  const rejected = validateSession(request, true); if (rejected) return rejected;
  const { identifier } = await params;
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(identifier).success) return json({ message: advertisementUnavailable }, 404);
  return forwardAdvertisement(request, `/advertisements/${identifier}`, z.void(), "DELETE");
}
