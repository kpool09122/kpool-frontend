import type { NextRequest } from "next/server";
import { z } from "zod";
import { advertisementCreateSchema, advertisementCreatedSchema, advertisementListSchema } from "@/gateways/advertisement/advertisements";
import { advertisementUnavailable } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardAdvertisement, json, validateSession } from "../routeSupport";
const pagination = z.object({ perPage: z.coerce.number().int().min(1).max(100), cursor: z.string().max(2048).nullable() });
export async function GET(request: NextRequest) {
  const rejected = validateSession(request); if (rejected) return rejected;
  const parsed = pagination.safeParse({ perPage: request.nextUrl.searchParams.get("perPage") ?? 24, cursor: request.nextUrl.searchParams.get("cursor") });
  if (!parsed.success) return json({ message: advertisementUnavailable }, 422);
  const params = new URLSearchParams({ perPage: String(parsed.data.perPage) });
  if (parsed.data.cursor) params.set("cursor", parsed.data.cursor);
  return forwardAdvertisement(request, `/advertisements?${params}`, advertisementListSchema);
}
export async function POST(request: NextRequest) {
  const rejected = validateSession(request, true); if (rejected) return rejected;
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return json({ message: advertisementUnavailable }, 415);
  try {
    const reader = request.body?.getReader(); if (!reader) return json({ message: advertisementUnavailable }, 422);
    let bytes = 0, text = ""; const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read(); if (done) break;
      bytes += value.byteLength; if (bytes > 16384) { await reader.cancel(); return json({ message: advertisementUnavailable }, 413); }
      text += decoder.decode(value, { stream: true });
    }
    const parsed = advertisementCreateSchema.safeParse(JSON.parse(text + decoder.decode()));
    if (!parsed.success) return json({ message: advertisementUnavailable }, 422);
    return forwardAdvertisement(request, "/advertisements", advertisementCreatedSchema, "POST", parsed.data, { includeValidationErrors: true });
  } catch { return json({ message: advertisementUnavailable }, 422); }
}
