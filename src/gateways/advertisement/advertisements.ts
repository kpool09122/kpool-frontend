import { advertisementApiTypes } from "@kpool/types";
import { z } from "zod";
import { browserApiFetch } from "@/gateways/support/browserApiFetch";
import { readApiErrorBody } from "@/gateways/support/apiError";

export const advertisementListSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "get" && endpoint.path === "/advertisements")!.response;
export const advertisementCreatedSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "post" && endpoint.path === "/advertisements")!.response;
const httpUrl = z.string().max(2048).url().refine(value => URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol));
export const advertisementCreateSchema = advertisementApiTypes.schemas.CreateAdvertisementRequest.extend({ destinationUrl: httpUrl, cpc: advertisementApiTypes.schemas.CreateAdvertisementRequest.shape.cpc.safe(), budget: advertisementApiTypes.schemas.CreateAdvertisementRequest.shape.budget.safe() }).strip().refine(value => value.budget >= value.cpc && new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime());
// The generated Detail currently aliases Summary; the live #1002 read model also
// returns these saved settings. Reuse their generated request definitions.
export const advertisementDetailSchema = advertisementApiTypes.schemas.AdvertisementDetail.extend(advertisementApiTypes.schemas.CreateAdvertisementRequest.pick({ destinationUrl: true, autoRenew: true }).shape);
export type Advertisement = z.infer<typeof advertisementDetailSchema>;
export type AdvertisementSummary = z.infer<typeof advertisementApiTypes.schemas.AdvertisementSummary>;
export type AdvertisementForm = { wikiIdentifier: string; imageIdentifier: string; mobileImageIdentifier: string; destinationUrl: string; cpc: string; budget: string; startsAt: string; endsAt: string; autoRenew: boolean };
const cents = (value: string) => /^\d{1,12}(\.\d{1,2})?$/.test(value) ? Number(value.split(".")[0]) * 100 + Number((value.split(".")[1] ?? "").padEnd(2, "0")) : NaN;
export const parseAdvertisementForm = (form: AdvertisementForm) => {
  const starts = new Date(form.startsAt), ends = new Date(form.endsAt);
  if (!Number.isFinite(starts.getTime()) || !Number.isFinite(ends.getTime())) return null;
  const parsed = advertisementCreateSchema.safeParse({ ...form, cpc: cents(form.cpc), budget: cents(form.budget), startsAt: starts.toISOString().replace(/\.\d{3}Z$/, "Z"), endsAt: ends.toISOString().replace(/\.\d{3}Z$/, "Z") });
  return parsed.success ? parsed.data : null;
};
const requestError = (status: number) => Object.assign(new Error("Advertisements unavailable."), { status });
export const advertisementErrorStatus = (error: unknown) => error && typeof error === "object" && "status" in error && typeof error.status === "number" ? error.status : 502;
type Options = { fetchAdapter?: typeof fetch; signal?: AbortSignal };
const read = async <T>(path: string, schema: z.ZodType<T>, { fetchAdapter = browserApiFetch, signal }: Options) => {
  try {
    const response = await fetchAdapter(`/api/advertisement/advertisements${path}`, { credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal });
    if (!response.ok) throw requestError(response.status);
    const parsed = schema.safeParse(await readApiErrorBody(response));
    if (!parsed.success) throw requestError(502);
    return parsed.data;
  } catch (error) { throw requestError(advertisementErrorStatus(error)); }
};
export const fetchAdvertisements = ({ cursor, ...options }: Options & { cursor?: string | null } = {}) => {
  const params = new URLSearchParams({ perPage: "24" });
  if (cursor) params.set("cursor", cursor);
  return read(`?${params}`, advertisementListSchema, options);
};
export const fetchAdvertisement = (identifier: string, options: Options = {}) => read(`/${encodeURIComponent(identifier)}`, advertisementDetailSchema, options);
export const createAdvertisement = async (body: z.infer<typeof advertisementCreateSchema>, { fetchAdapter = browserApiFetch, signal }: Options = {}) => {
  const payload = advertisementCreateSchema.safeParse(body);
  if (!payload.success) return { ok: false as const, status: 422 };
  try {
    const response = await fetchAdapter("/api/advertisement/advertisements", { method: "POST", credentials: "include", cache: "no-store", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(payload.data), signal });
    if (!response.ok) return { ok: false as const, status: response.status };
    const parsed = advertisementCreatedSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { ok: true as const, identifier: parsed.data.advertisementIdentifier } : { ok: false as const, status: 502 };
  } catch { return { ok: false as const, status: 502 }; }
};

export const advertisementUpdateSchema = advertisementApiTypes.schemas.UpdateAdvertisementRequest.extend({ destinationUrl: httpUrl, cpc: advertisementApiTypes.schemas.UpdateAdvertisementRequest.shape.cpc.safe(), budget: advertisementApiTypes.schemas.UpdateAdvertisementRequest.shape.budget.safe() }).strip().refine(value => value.budget >= value.cpc && new Date(value.endsAt).getTime() > new Date(value.startsAt).getTime());
export const advertisementUpdatedSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "patch" && endpoint.path === "/advertisements/:advertisementIdentifier")!.response;
export const updateAdvertisement = async (identifier: string, body: z.infer<typeof advertisementUpdateSchema>, { fetchAdapter = browserApiFetch, signal }: Options = {}) => {
  const payload = advertisementUpdateSchema.safeParse(body);
  if (!payload.success) return { ok: false as const, status: 422 };
  try {
    const response = await fetchAdapter(`/api/advertisement/advertisements/${encodeURIComponent(identifier)}`, { method: "PATCH", credentials: "include", cache: "no-store", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(payload.data), signal });
    if (!response.ok) return { ok: false as const, status: response.status };
    const parsed = advertisementUpdatedSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { ok: true as const, advertisement: parsed.data } : { ok: false as const, status: 502 };
  } catch { return { ok: false as const, status: 502 }; }
};

export const deleteAdvertisement = async (identifier: string, { fetchAdapter = browserApiFetch, signal }: Options = {}) => {
  try {
    const response = await fetchAdapter(`/api/advertisement/advertisements/${encodeURIComponent(identifier)}`, { method: "DELETE", credentials: "include", cache: "no-store", headers: { Accept: "application/json" }, signal });
    return response.status === 204 ? { ok: true as const } : { ok: false as const, status: response.ok ? 502 : response.status };
  } catch { return { ok: false as const, status: 502 }; }
};
