import { advertisementApiTypes } from "@kpool/types";
import type { z } from "zod";
import { browserApiFetch } from "@/gateways/support/browserApiFetch";
import { readApiErrorBody } from "@/gateways/support/apiError";

export const principalSchema = advertisementApiTypes.schemas.PrincipalSnapshot;
export const createdPrincipalSchema = advertisementApiTypes.schemas.PrincipalSummary;
export type AdvertisementPrincipal = z.infer<typeof principalSchema>;
export type AdvertisementState = { status: "missing" } | { status: "available"; principal: AdvertisementPrincipal } | { status: "error"; httpStatus?: number };
export const advertisementUnavailable = "Advertisement is temporarily unavailable.";
export const getAdvertisementApiBaseUrl = () => {
  const base = process.env.KPOOL_ADVERTISEMENT_API_BASE_URL?.replace(/\/+$/, "");
  return base ? base.endsWith("/api/v1/advertisement") ? base : `${base}/api/v1/advertisement` : null;
};
export const getAdvertisementPrincipal = async ({ fetchAdapter = browserApiFetch, signal }: { fetchAdapter?: typeof fetch; signal?: AbortSignal } = {}): Promise<AdvertisementState> => {
  try {
    const response = await fetchAdapter("/api/advertisement/principal/me", { credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal });
    if (response.status === 404) return { status: "missing" };
    if (!response.ok) return { status: "error", httpStatus: response.status };
    const parsed = principalSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { status: "available", principal: parsed.data } : { status: "error" };
  } catch { return { status: "error" }; }
};
export const activateAdvertisement = async ({ fetchAdapter = browserApiFetch }: { fetchAdapter?: typeof fetch } = {}) => {
  try {
    const response = await fetchAdapter("/api/advertisement/activation", { method: "POST", credentials: "include", cache: "no-store", headers: { Accept: "application/json" } });
    if (!response.ok) return { ok: false as const, status: response.status };
    const parsed = createdPrincipalSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { ok: true as const } : { ok: false as const, status: 502 };
  } catch { return { ok: false as const, status: 502 }; }
};
