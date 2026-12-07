import { makeApi, Zodios, type ZodiosOptions } from "@zodios/core";
import { z } from "zod";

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
const KPool_Common_PrincipalStatusConflictProblem = KPool_Common_ProblemDetails;

export const schemas = {
  KPool_Common_ProblemDetails,
  KPool_Common_PrincipalStatusConflictProblem,
};

const endpoints = makeApi([
  {
    method: "post",
    path: "/stripe/connect",
    alias: "StripeWebhookOperations_receiveStripeWebhook",
    description: `Verify the Stripe signature and timestamp using the Connect endpoint secret. Process account.updated for payout capability. Bank notifications fetch all current bank accounts from Stripe. Creation and update events write the banks in the current Stripe snapshot. Deletion events deactivate the referenced bank only after it is absent from that snapshot and update any changed defaults on remaining synchronized banks. Duplicate or reordered notifications do not restore deleted banks. Non-bank external accounts and unsupported events do not change bank data. Unmapped connected Accounts are acknowledged without writes. A missing webhook secret returns 500. Bank account retrieval and persistence failures return 500 and roll back the transaction. Never log the webhook payload.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z.unknown(),
      },
      {
        name: "Stripe-Signature",
        type: "Header",
        schema: z.string(),
      },
    ],
    response: z
      .object({ status: z.enum(["accepted", "ignored"]) })
      .passthrough(),
    errors: [
      {
        status: 400,
        description: `The server could not understand the request due to invalid syntax.`,
        schema: z
          .object({ status: z.enum(["invalid_event", "invalid_account"]) })
          .passthrough(),
      },
      {
        status: 500,
        description: `Server error`,
        schema: KPool_Common_ProblemDetails,
      },
    ],
  },
]);

export const webhookApi = new Zodios(endpoints);

export function createApiClient(baseUrl: string, options?: ZodiosOptions) {
  return new Zodios(baseUrl, endpoints, options);
}
