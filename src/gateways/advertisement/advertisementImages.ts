import { advertisementApiTypes } from "@kpool/types";
import { z } from "zod";
import { browserApiFetch } from "@/gateways/support/browserApiFetch";
import { readApiErrorBody } from "@/gateways/support/apiError";

export const uploadedAdvertisementImageSchema = advertisementApiTypes.schemas.UploadedImage;
export const advertisementImageListSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "get" && endpoint.path === "/images")!.response;
export const advertisementUploadSchema = advertisementApiTypes.schemas.UploadImageRequest;
export type AdvertisementImage = z.infer<typeof uploadedAdvertisementImageSchema>;
const requestError = (status: number) => Object.assign(new Error("Advertisement images unavailable."), { status });
export const advertisementImageErrorStatus = (error: unknown) => error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502;

export const fetchAdvertisementImages = async ({ cursor, signal, fetchAdapter = browserApiFetch }: { cursor?: string | null; signal?: AbortSignal; fetchAdapter?: typeof fetch } = {}) => {
  const params = new URLSearchParams({ perPage: "24" });
  if (cursor) params.set("cursor", cursor);
  try {
    const response = await fetchAdapter(`/api/advertisement/images?${params}`, { credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal });
    if (!response.ok) throw requestError(response.status);
    const parsed = advertisementImageListSchema.safeParse(await readApiErrorBody(response));
    if (!parsed.success) throw requestError(502);
    return parsed.data;
  } catch (error) {
    throw requestError(advertisementImageErrorStatus(error));
  }
};

export const uploadAdvertisementImage = async (base64EncodedImage: string, { signal, fetchAdapter = browserApiFetch }: { signal?: AbortSignal; fetchAdapter?: typeof fetch } = {}) => {
  try {
    const response = await fetchAdapter("/api/advertisement/images", { method: "POST", credentials: "include", cache: "no-store", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify({ base64EncodedImage }), signal });
    if (!response.ok) return { ok: false as const, status: response.status };
    const parsed = uploadedAdvertisementImageSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { ok: true as const, image: parsed.data } : { ok: false as const, status: 502 };
  } catch {
    return { ok: false as const, status: 502 };
  }
};

export const deleteAdvertisementImage = async (identifier: string, { signal, fetchAdapter = browserApiFetch }: { signal?: AbortSignal; fetchAdapter?: typeof fetch } = {}) => {
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(identifier).success) return { ok: false as const, status: 404 };
  try {
    const response = await fetchAdapter(`/api/advertisement/images/${identifier}`, { method: "DELETE", credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal });
    if (response.status === 204) return { ok: true as const };
    if (response.status >= 400) {
      const problem = advertisementApiTypes.schemas.KPool_Common_ProblemDetails.safeParse(await readApiErrorBody(response));
      const message = problem.success ? problem.data.detail : undefined;
      if (message?.trim()) return { ok: false as const, status: response.status, message };
    }
    return { ok: false as const, status: response.ok ? 502 : response.status };
  } catch { return { ok: false as const, status: 502 }; }
};

// Never follow the backend imageUrl: bytes stay behind the same-origin authenticated BFF.
export const fetchAdvertisementImageBlob = async (identifier: string, signal?: AbortSignal, fetchAdapter = browserApiFetch) => {
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(identifier).success) return null;
  try {
    const response = await fetchAdapter(`/api/advertisement/images/${identifier}`, { credentials: "include", cache: "no-store", signal });
    if (!response.ok || response.headers.get("content-type")?.split(";")[0] !== "image/webp") return null;
    return await response.blob();
  } catch { return null; }
};

export const maxAdvertisementImageBytes = 5 * 1024 * 1024;
const advertisementImageTypes = ["image/jpeg", "image/png", "image/webp"];
export const advertisementImageAccept = advertisementImageTypes.join(",");
export const validateAdvertisementFile = (file: File) =>
  file.size > 0 && file.size <= maxAdvertisementImageBytes && advertisementImageTypes.includes(file.type);

export function advertisementCropPayload(dataUrl: string) {
  const [prefix, base64] = dataUrl.split(",", 2);
  if (!base64 || !advertisementImageTypes.some(type => prefix === `data:${type};base64`)) {
    return { error: "invalid" } as const;
  }
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  if (base64.length / 4 * 3 - padding > maxAdvertisementImageBytes) {
    return { error: "cropTooLarge" } as const;
  }
  return { base64 } as const;
}
