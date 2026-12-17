// Generated with openapi-zod-client@1.18.3 --export-schemas --api-client-name advertisementApi
// Source: kpool09122/kpool-backend@de08a37b00869b49995f765c872b3c3b0ab58636
// doc/openapi/KPool.AdvertisementApi.openapi.yaml
import { makeApi, Zodios, type ZodiosOptions } from "@zodios/core";
import { z } from "zod";

const KPool_Common_Uuid = z.string();
const PrincipalSummary = z
  .object({
    principalIdentifier: KPool_Common_Uuid.uuid(),
    identityIdentifier: KPool_Common_Uuid.uuid(),
  })
  .passthrough();
const KPool_Common_ProblemDetails = z
  .object({
    type: z.string(),
    status: z.number().int(),
    title: z.string(),
    detail: z.string(),
    instance: z.string(),
    code: z.string(),
  })
  .partial()
  .passthrough();
const PrincipalConditionClause = z
  .object({
    field: z.literal("resource:accountId"),
    operator: z.enum(["eq", "ne", "in", "not_in"]),
    value: z.union([z.string(), z.array(z.string())]),
  })
  .passthrough();
const PrincipalPolicyStatement = z
  .object({
    effect: z.enum(["allow", "deny"]),
    actions: z.array(
      z.enum(["principal_group_read", "principal_group_manage"])
    ),
    resourceTypes: z.array(z.literal("principal_group")),
    condition: z
      .object({ clauses: z.array(PrincipalConditionClause) })
      .passthrough()
      .nullable(),
  })
  .passthrough();
const PrincipalPolicySummary = z
  .object({
    policyIdentifier: KPool_Common_Uuid.uuid(),
    name: z.string(),
    statements: z.array(PrincipalPolicyStatement),
  })
  .passthrough();
const PrincipalSnapshot = z
  .object({
    principalIdentifier: KPool_Common_Uuid.uuid(),
    identityIdentifier: KPool_Common_Uuid.uuid(),
    status: z.enum(["active", "suspended", "forced_stop"]),
    policies: z.array(PrincipalPolicySummary),
  })
  .passthrough();
const KPool_Common_PrincipalStatusConflictProblem = KPool_Common_ProblemDetails;

export const schemas = {
  KPool_Common_Uuid,
  PrincipalSummary,
  KPool_Common_ProblemDetails,
  PrincipalConditionClause,
  PrincipalPolicyStatement,
  PrincipalPolicySummary,
  PrincipalSnapshot,
  KPool_Common_PrincipalStatusConflictProblem,
};

const endpoints = makeApi([
  {
    method: "post",
    path: "/activation",
    alias: "ActivationOperations_activateAdvertisement",
    description: `Explicitly enable Advertisement for the original authenticated identity and current effective Account. No identity or account input is accepted. Requires an active corporation Account and active direct membership. All members join Default with General; Account Owners also join Owners with Owner. Duplicate enrollment returns 409 without restoring status or permissions. Does not register an advertiser, review documents, register cards or authorize ad publication.`,
    requestFormat: "json",
    response: PrincipalSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 409,
        description: `The request conflicts with the current state of the server.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 419,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
  {
    method: "get",
    path: "/principal/me",
    alias: "PrincipalOperations_getCurrentPrincipal",
    description: `Return the original authenticated identity&#x27;s Advertisement principal for the current effective Account. No arbitrary account selection is accepted. Requires direct membership in the selected corporation Account (403 otherwise); returns 404 when eligible but not enabled. Account, Account Principal and Advertisement Principal suspension does not prevent reading this snapshot. Does not require group management permissions.`,
    requestFormat: "json",
    response: PrincipalSnapshot,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 403,
        description: `Access is forbidden.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 404,
        description: `The server cannot find the requested resource.`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 429,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 503,
        description: `Service unavailable.`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
]);

export const advertisementApi = new Zodios(endpoints);

export function createApiClient(baseUrl: string, options?: ZodiosOptions) {
  return new Zodios(baseUrl, endpoints, options);
}
