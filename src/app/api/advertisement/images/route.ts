import type { NextRequest } from "next/server";
import { z } from "zod";
import { advertisementImageListSchema, advertisementUploadSchema, maxAdvertisementImageBytes, uploadedAdvertisementImageSchema } from "@/gateways/advertisement/advertisementImages";
import { advertisementUnavailable } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardAdvertisement, json, validateSession } from "../routeSupport";

const paginationSchema = z.object({ perPage: z.coerce.number().int().min(1).max(100), cursor: z.string().max(2048).nullable() });
export async function GET(request: NextRequest) {
  const rejected = validateSession(request);
  if (rejected) return rejected;
  const parsed = paginationSchema.safeParse({ perPage: request.nextUrl.searchParams.get("perPage") ?? 24, cursor: request.nextUrl.searchParams.get("cursor") });
  if (!parsed.success) return json({ message: advertisementUnavailable }, 422);
  const params = new URLSearchParams({ perPage: String(parsed.data.perPage) });
  if (parsed.data.cursor) params.set("cursor", parsed.data.cursor);
  return forwardAdvertisement(request, `/images?${params}`, advertisementImageListSchema);
}

// Bounded even for chunked bodies or a forged/missing Content-Length.
const maxBase64Length = Math.ceil(maxAdvertisementImageBytes / 3) * 4;
const maxBodyBytes = maxBase64Length + 1024; // Allow for the JSON envelope.
export async function POST(request: NextRequest) {
  const rejected = validateSession(request, true);
  if (rejected) return rejected;
  if (Number(request.headers.get("content-length")) > maxBodyBytes) return json({ message: advertisementUnavailable }, 413);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return json({ message: advertisementUnavailable }, 415);
  try {
    const reader = request.body?.getReader();
    if (!reader) return json({ message: advertisementUnavailable }, 422);
    const decoder = new TextDecoder();
    let length = 0, text = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maxBodyBytes) { await reader.cancel(); return json({ message: advertisementUnavailable }, 413); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const parsed = advertisementUploadSchema.strip().safeParse(JSON.parse(text));
    if (!parsed.success) return json({ message: advertisementUnavailable }, 422);
    const base64 = parsed.data.base64EncodedImage;
    if (!base64 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || Buffer.byteLength(base64, "base64") > maxAdvertisementImageBytes) return json({ message: advertisementUnavailable }, 422);
    return forwardAdvertisement(request, "/images", uploadedAdvertisementImageSchema, "POST", parsed.data);
  } catch {
    return json({ message: advertisementUnavailable }, 422);
  }
}
