import { monetizationApiTypes } from "@kpool/types";
import { z } from "zod";
import { browserApiFetch } from "@/gateways/support/browserApiFetch";
import { readApiErrorBody } from "@/gateways/support/apiError";
import { isCountryCodeOption } from "@/utils/countryOptions";
import type { MonetizationPrincipal } from "./monetizationPrincipal";
export type BankFailure = { ok: false; status: number; code?: string };
type BankResult<T> = { ok: true; data: T } | BankFailure;
export const bankAccountsSchema =
  monetizationApiTypes.schemas.BankAccounts.strip().extend({
    bankAccounts: z.array(
      monetizationApiTypes.schemas.BankAccountSummary.strip(),
    ),
  });
export const onboardingRequestSchema =
  monetizationApiTypes.schemas.OnboardSellerRequestBody.strict().extend({
    countryCode: monetizationApiTypes.schemas.SellerOnboardingCountryCode.refine(isCountryCodeOption),
  });
export type BankOnboardingRequest = z.infer<typeof onboardingRequestSchema>;
// Links are short-lived credentials. Restrict navigation and never persist/log them.
const stripeUrl = (hostnames: readonly string[]) =>
  z.string().url().refine((value) => {
    try {
      const url = new URL(value);
      return (
        url.protocol === "https:" &&
        hostnames.includes(url.hostname) &&
        !url.username &&
        !url.password &&
        !url.port
      );
    } catch {
      return false;
    }
  });
export const stripeConnectUrl = stripeUrl(["connect.stripe.com"]);
export const onboardingLinkSchema =
  monetizationApiTypes.schemas.SellerOnboardingSummary.strip().extend({
    onboardingUrl: stripeUrl(["accounts.stripe.com", "connect.stripe.com"]),
  });
const managementEndpoint = monetizationApiTypes.monetizationApi.api.find(
  (endpoint) =>
    endpoint.method === "post" &&
    endpoint.path === "/bank-accounts/management-links",
)!;
export const managementLinkSchema = managementEndpoint.response.pipe(
  z.object({ managementUrl: stripeConnectUrl }),
);
export const hasBankPermission = (
  principal: MonetizationPrincipal,
  account: string,
) => {
  const matches = principal.policies
    .flatMap((p) => p.statements)
    .filter(
      (s) =>
        s.actions.includes("bank_account_manage") &&
        s.resourceTypes.includes("bank_account") &&
        (s.condition?.clauses ?? []).every(
          (c) =>
            c.field === "resource:accountId" &&
            (c.operator === "eq"
              ? c.value === account
              : c.operator === "ne"
                ? c.value !== account
                : c.operator === "in"
                  ? (Array.isArray(c.value) ? c.value : [c.value]).includes(
                      account,
                    )
                  : !(Array.isArray(c.value) ? c.value : [c.value]).includes(
                      account,
                    )),
        ),
    );
  return (
    principal.status === "active" &&
    matches.some((s) => s.effect === "allow") &&
    !matches.some((s) => s.effect === "deny")
  );
};
async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  method: "GET" | "POST",
  body?: BankOnboardingRequest,
  signal?: AbortSignal,
): Promise<BankResult<T>> {
  try {
    const response = await browserApiFetch(
      `/api/monetization/bank-accounts${path}`,
      {
        method,
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal,
      },
    );
    const payload = await readApiErrorBody(response);
    if (!response.ok)
      return {
        ok: false,
        status: response.status,
        ...(response.status === 401 &&
        payload &&
        typeof payload === "object" &&
        "code" in payload &&
        payload.code === "recent_authentication_required"
          ? { code: "recent_authentication_required" }
          : {}),
      };
    const parsed = schema.safeParse(payload);
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, status: 502 };
  } catch {
    return { ok: false, status: 502 };
  }
}
export const bankAccountsApi = {
  list: (signal?: AbortSignal) =>
    request("", bankAccountsSchema, "GET", undefined, signal),
  onboarding: (body: BankOnboardingRequest) =>
    request("/onboarding-links", onboardingLinkSchema, "POST", body),
  management: () => request("/management-links", managementLinkSchema, "POST"),
};
