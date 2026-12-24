import { advertisementApiTypes } from "@kpool/types";
import { z } from "zod";
import { browserApiFetch } from "@/gateways/support/browserApiFetch";
import { readApiErrorBody } from "@/gateways/support/apiError";

export const advertisementListSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "get" && endpoint.path === "/advertisements")!.response;
export const advertisementCreatedSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "post" && endpoint.path === "/advertisements")!.response;
const httpUrl = z.string().max(2048).url().refine(value => URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol));
const validateTerms = (value: { cpc: number; budget: number; startsAt: string; endsAt: string }, context: z.RefinementCtx) => {
  if (value.budget < value.cpc) context.addIssue({ code: "custom", path: ["budget"], message: "budgetBelowCpc" });
  if (!(new Date(value.endsAt) > new Date(value.startsAt))) context.addIssue({ code: "custom", path: ["endsAt"], message: "endBeforeStart" });
};
export const advertisementCreateSchema = advertisementApiTypes.schemas.CreateAdvertisementRequest.extend({ destinationUrl: httpUrl, cpc: advertisementApiTypes.schemas.CreateAdvertisementRequest.shape.cpc.safe(), budget: advertisementApiTypes.schemas.CreateAdvertisementRequest.shape.budget.safe() }).strip().superRefine(validateTerms);
// The generated Detail currently aliases Summary; the live #1002 read model also
// returns these saved settings. Reuse their generated request definitions.
export const advertisementDetailSchema = advertisementApiTypes.schemas.AdvertisementDetail.extend(advertisementApiTypes.schemas.CreateAdvertisementRequest.pick({ destinationUrl: true, autoRenew: true }).shape);
export type Advertisement = z.infer<typeof advertisementDetailSchema>;
export type AdvertisementSummary = z.infer<typeof advertisementApiTypes.schemas.AdvertisementSummary>;
export type AdvertisementForm = { wikiIdentifier: string; imageIdentifier: string; mobileImageIdentifier: string; destinationUrl: string; cpc: string; budget: string; startsAt: string; endsAt: string; autoRenew: boolean };
const cents = (value: string) => /^\d{1,12}(\.\d{1,2})?$/.test(value) ? Number(value.split(".")[0]) * 100 + Number((value.split(".")[1] ?? "").padEnd(2, "0")) : NaN;
const isoDateTime = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString().replace(/\.\d{3}Z$/, "Z") : undefined;
};
export const advertisementEndLimit = (startsAt: Date) => {
  const limit = new Date(startsAt.getTime());
  const startDay = limit.getUTCDate();
  // Day 0 of the month after next is the last day of the next month.
  limit.setUTCMonth(limit.getUTCMonth() + 2, 0);
  limit.setUTCDate(Math.min(startDay, limit.getUTCDate()));
  return limit;
};
const advertisementFormSchema = advertisementCreateSchema.superRefine((value, context) => {
  if (new Date(value.endsAt) > advertisementEndLimit(new Date(value.startsAt))) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: "periodTooLong" });
  }
});
export const parseAdvertisementForm = (form: AdvertisementForm) =>
  advertisementFormSchema.safeParse({ ...form, cpc: cents(form.cpc), budget: cents(form.budget), startsAt: isoDateTime(form.startsAt), endsAt: isoDateTime(form.endsAt) });

export const advertisementValidationErrorSchema = z.object({
  detail: z.string().optional(),
  errors: z.record(z.array(z.string())).optional(),
});

const formRequestFailure = async (response: Response) => {
  const failure = { ok: false as const, status: response.status };
  if (response.status !== 422) return failure;
  const parsed = advertisementValidationErrorSchema.safeParse(await readApiErrorBody(response));
  if (!parsed.success) return failure;
  const { detail, errors } = parsed.data;
  const messages = [...new Set([detail ?? "", ...Object.values(errors ?? {}).flat()].filter(message => message.trim()))];
  return messages.length ? { ...failure, messages } : failure;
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
    if (!response.ok) return formRequestFailure(response);
    const parsed = advertisementCreatedSchema.safeParse(await readApiErrorBody(response));
    return parsed.success ? { ok: true as const, identifier: parsed.data.advertisementIdentifier } : { ok: false as const, status: 502 };
  } catch { return { ok: false as const, status: 502 }; }
};

export const advertisementUpdateSchema = advertisementApiTypes.schemas.UpdateAdvertisementRequest.extend({ destinationUrl: httpUrl, cpc: advertisementApiTypes.schemas.UpdateAdvertisementRequest.shape.cpc.safe(), budget: advertisementApiTypes.schemas.UpdateAdvertisementRequest.shape.budget.safe() }).strip().superRefine(validateTerms);
export const advertisementUpdatedSchema = advertisementApiTypes.advertisementApi.api.find(endpoint => endpoint.method === "patch" && endpoint.path === "/advertisements/:advertisementIdentifier")!.response;
export const updateAdvertisement = async (identifier: string, body: z.infer<typeof advertisementUpdateSchema>, { fetchAdapter = browserApiFetch, signal }: Options = {}) => {
  const payload = advertisementUpdateSchema.safeParse(body);
  if (!payload.success) return { ok: false as const, status: 422 };
  try {
    const response = await fetchAdapter(`/api/advertisement/advertisements/${encodeURIComponent(identifier)}`, { method: "PATCH", credentials: "include", cache: "no-store", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(payload.data), signal });
    if (!response.ok) return formRequestFailure(response);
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
