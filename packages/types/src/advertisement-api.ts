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
const AdvertisementSummary = z
  .object({
    advertisementIdentifier: KPool_Common_Uuid.uuid(),
    wikiIdentifier: KPool_Common_Uuid.uuid(),
    wikiName: z.string().nullable(),
    imageIdentifier: KPool_Common_Uuid.uuid(),
    imageUrl: z.string(),
    mobileImageIdentifier: KPool_Common_Uuid.uuid(),
    mobileImageUrl: z.string(),
    cpc: z.number().int().gte(20),
    budget: z.number().int().gte(20),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    status: z.enum(["unpublished", "active", "stopped"]),
  })
  .passthrough();
const CreateAdvertisementRequest = z
  .object({
    wikiIdentifier: KPool_Common_Uuid.uuid(),
    imageIdentifier: KPool_Common_Uuid.uuid(),
    mobileImageIdentifier: KPool_Common_Uuid.uuid(),
    destinationUrl: z.string().url(),
    cpc: z.number().int().gte(20),
    budget: z.number().int().gte(20),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    autoRenew: z.boolean(),
  })
  .passthrough();
const UpdateAdvertisementRequest = z
  .object({
    imageIdentifier: KPool_Common_Uuid.uuid(),
    mobileImageIdentifier: KPool_Common_Uuid.uuid(),
    destinationUrl: z.string().url(),
    cpc: z.number().int().gte(20),
    budget: z.number().int().gte(20),
    startsAt: z.string().datetime({ offset: true }),
    endsAt: z.string().datetime({ offset: true }),
    autoRenew: z.boolean(),
  })
  .passthrough();
const AdvertisementDetail = AdvertisementSummary;
const UploadImageRequest = z
  .object({ base64EncodedImage: z.string().max(6990508) })
  .passthrough();
const UploadedImage = z
  .object({
    imageIdentifier: KPool_Common_Uuid.uuid(),
    imageUrl: z.string(),
    uploadedAt: z.string().datetime({ offset: true }),
  })
  .passthrough();
const PrincipalGroupMember = z
  .object({
    principalIdentifier: KPool_Common_Uuid.uuid(),
    identityIdentifier: KPool_Common_Uuid.uuid(),
    identityName: z.string(),
    email: z.string(),
    status: z.enum(["active", "suspended", "forced_stop"]),
  })
  .passthrough();
const PrincipalGroup = z
  .object({
    principalGroupIdentifier: KPool_Common_Uuid.uuid(),
    accountIdentifier: KPool_Common_Uuid.uuid(),
    name: z.string(),
    description: z.string().nullable(),
    roleIdentifiers: z.array(KPool_Common_Uuid),
    isDefault: z.boolean(),
    members: z.array(PrincipalGroupMember),
  })
  .passthrough();
const PrincipalGroupMembersUpdate = z
  .object({
    principalGroupIdentifier: KPool_Common_Uuid.uuid(),
    principalIdentifiers: z.array(KPool_Common_Uuid),
  })
  .passthrough();
const PrincipalStatusUpdate = z
  .object({
    principalIdentifier: KPool_Common_Uuid.uuid(),
    status: z.enum(["active", "suspended", "forced_stop"]),
  })
  .passthrough();
const UpdatePrincipalGroupMembersRequest = z
  .object({
    principalGroups: z.array(PrincipalGroupMembersUpdate),
    principalStatuses: z.array(PrincipalStatusUpdate),
  })
  .partial()
  .passthrough();
const UpdatedPrincipalGroup = z
  .object({
    principalGroupIdentifier: KPool_Common_Uuid.uuid(),
    accountIdentifier: KPool_Common_Uuid.uuid(),
    name: z.string(),
    description: z.string().nullable(),
    isDefault: z.boolean(),
    memberCount: z.number().int(),
  })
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
      z.enum([
        "principal_group_read",
        "principal_group_manage",
        "image_read",
        "image_upload",
        "image_delete",
        "advertisement_create",
        "advertisement_read",
        "advertisement_update",
        "advertisement_delete",
      ])
    ),
    resourceTypes: z.array(
      z.enum(["principal_group", "image", "advertisement"])
    ),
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
    accountPrincipalCount: z.number().int().gte(1),
    policies: z.array(PrincipalPolicySummary),
  })
  .passthrough();
const KPool_Common_PrincipalStatusConflictProblem = KPool_Common_ProblemDetails;

export const schemas = {
  KPool_Common_Uuid,
  PrincipalSummary,
  KPool_Common_ProblemDetails,
  AdvertisementSummary,
  CreateAdvertisementRequest,
  UpdateAdvertisementRequest,
  AdvertisementDetail,
  UploadImageRequest,
  UploadedImage,
  PrincipalGroupMember,
  PrincipalGroup,
  PrincipalGroupMembersUpdate,
  PrincipalStatusUpdate,
  UpdatePrincipalGroupMembersRequest,
  UpdatedPrincipalGroup,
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
    description: `Explicitly enable Advertisement for the original authenticated identity and current effective Account. No identity or account input is accepted. Requires an active corporation Account and active direct membership. All members join Default with General; Account Owners also join Owners with Owner and Administrator with Administrator (image read/upload/delete and advertisement create/read/update/delete). All activations prepare the Administrator group but do not add general members to it. Duplicate enrollment returns 409 without restoring status or permissions. Does not register an advertiser, review documents, register cards or authorize ad publication.`,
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
    path: "/advertisements",
    alias: "AdvertisementOperations_listAdvertisements",
    description: `List only the selected corporation&#x27;s advertisements, including unpublished, active and stopped, in advertisementIdentifier descending order. Requires active direct membership of the server-resolved Account, active Advertisement Principal and fresh advertisement_read permission (initially Administrator only). Uses the common advertisement_read Action on advertisement resources for list/detail authorization. An unenrolled Advertisement Principal returns 404 at context resolution. Account/Principal input cannot change the selection. Returns an empty advertisements array and null nextCursor when empty. Missing read permission returns 403. Amounts are USD cents; imageUrl uses the existing corporation-scoped preview API. No destination URL, review history or delivery statistics are returned.`,
    requestFormat: "json",
    parameters: [
      {
        name: "cursor",
        type: "Query",
        schema: z.string().max(2048).nullish(),
      },
      {
        name: "perPage",
        type: "Query",
        schema: z.number().int().gte(1).lte(100).nullish(),
      },
    ],
    response: z
      .object({
        advertisements: z.array(AdvertisementSummary),
        nextCursor: z.string().nullable(),
      })
      .passthrough(),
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
        status: 422,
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
    method: "post",
    path: "/advertisements",
    alias: "AdvertisementOperations_createAdvertisement",
    description: `Create an unpublished advertisement, not a request or delivery. Requires active direct membership of the selected corporation Account, active Advertisement Principal and fresh advertisement_create permission (initially Administrator only). Account and actor are resolved by the server. Wiki must exist. imageIdentifier is the desktop image and mobileImageIdentifier is the mobile image. Both fields are required. Both images must belong to the corporation. The start time cannot be in the past. A missing or foreign image or a missing Wiki returns 404; permission failure returns 403; invalid URL, USD-cent amounts or period return 422. Stop/resume cannot activate an unpublished advertisement. Existing approved advertisements retain their active/stopped behavior. Submission and initial publication are out of scope.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: CreateAdvertisementRequest,
      },
    ],
    response: z
      .object({ advertisementIdentifier: KPool_Common_Uuid.uuid() })
      .passthrough(),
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
        status: 419,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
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
    method: "delete",
    path: "/advertisements/:advertisementIdentifier",
    alias: "AdvertisementOperations_deleteAdvertisement",
    description: `Delete an unpublished advertisement with no request references in the server-resolved corporation Account. Requires active direct membership, active Advertisement Principal and fresh advertisement_delete permission (initially Administrator only). Does not require advertisement_read or image_delete. Returns 204 with no body; permission failure returns 403 before target lookup; absent or foreign advertisements return 404; active/stopped advertisements or references from any request status return 409. Deletes only the advertisement record, preserving desktop/mobile image materials and all request history. The deleted advertisement disappears from listing and detail. Existing request foreign keys remain restrictive.`,
    requestFormat: "json",
    parameters: [
      {
        name: "advertisementIdentifier",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: z.void(),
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
        status: 422,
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
    method: "patch",
    path: "/advertisements/:advertisementIdentifier",
    alias: "AdvertisementOperations_updateAdvertisement",
    description: `Directly update only an unpublished advertisement without any pending review request in the server-resolved corporation Account. Requires active direct membership, active Advertisement Principal and fresh advertisement_update permission (initially Administrator only). Does not require advertisement_read, advertisement_create or image_read. All editable fields are required and validated together using creation constraints, including corporation ownership of both images, HTTP(S) URL, USD-cent CPC/budget and a valid UTC contract period. A changed start time cannot be in the past; an existing past start time can be retained when editing other fields. Preserves identifier, Account, Wiki and unpublished status; creates no review request. Returns the updated advertisement. Permission failure returns 403; missing/foreign advertisement or image returns 404; active/stopped advertisements or pending review return 409; invalid input returns 422.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: UpdateAdvertisementRequest,
      },
      {
        name: "advertisementIdentifier",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: z
      .object({
        advertisementIdentifier: KPool_Common_Uuid.uuid(),
        wikiIdentifier: KPool_Common_Uuid.uuid(),
        imageIdentifier: KPool_Common_Uuid.uuid(),
        mobileImageIdentifier: KPool_Common_Uuid.uuid(),
        destinationUrl: z.string().url(),
        cpc: z.number().int().gte(20),
        budget: z.number().int().gte(20),
        startsAt: z.string().datetime({ offset: true }),
        endsAt: z.string().datetime({ offset: true }),
        autoRenew: z.boolean(),
        status: z.literal("unpublished"),
      })
      .passthrough(),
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
        status: 422,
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
    path: "/advertisements/:advertisementIdentifier",
    alias: "AdvertisementOperations_getAdvertisement",
    description: `Return saved settings of an advertisement in the server-resolved corporation Account, including unpublished, active and stopped advertisements. Requires active direct Account membership, active Advertisement Principal and fresh advertisement_read permission, shared with listing (initially Administrator only). No Account or Principal input is accepted. Insufficient permission returns 403 before looking up the advertisement; absent or foreign advertisements return 404. An unenrolled Principal returns 404 at context resolution. The selected Wiki is identified by wikiIdentifier and displayed using wikiName. Amounts are USD cents. imageUrl refers to the existing corporation-scoped image API and requires image_read separately. Does not include review history or delivery statistics.`,
    requestFormat: "json",
    parameters: [
      {
        name: "advertisementIdentifier",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: AdvertisementDetail,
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
        status: 422,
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
    method: "post",
    path: "/images",
    alias: "ImageOperations_uploadImage",
    description: `Upload one new owned image. Requires active direct corporation membership, active Advertisement Principal and image_upload. Account and uploader are resolved by the server. Administrator alone initially receives image grants; Owners/Default alone cannot upload. Registration does not request ad publication or review. Storage/DB failures clean up the upload and roll back persistence.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z
          .object({ base64EncodedImage: z.string().max(6990508) })
          .passthrough(),
      },
    ],
    response: UploadedImage,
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
        status: 419,
        description: `Client error`,
        schema: KPool_Common_ProblemDetails,
      },
      {
        status: 422,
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
    path: "/images",
    alias: "ImageOperations_listImages",
    description: `List the current corporation&#x27;s images by uploadedAt and then imageIdentifier, both descending. Includes uploads by other members of the same corporation. Each request requires image_read permission and active account membership.`,
    requestFormat: "json",
    parameters: [
      {
        name: "cursor",
        type: "Query",
        schema: z.string().max(2048).nullish(),
      },
      {
        name: "perPage",
        type: "Query",
        schema: z.number().int().gte(1).lte(100).nullish(),
      },
    ],
    response: z
      .object({
        images: z.array(UploadedImage),
        nextCursor: z.string().nullable(),
      })
      .passthrough(),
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
        status: 422,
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
    method: "delete",
    path: "/images/:imageIdentifier",
    alias: "ImageOperations_deleteImage",
    description: `Delete an image in the effective corporation Account. Requires active direct membership, active Advertisement Principal and fresh image_delete permission (initially Administrator only, not Owners/Default alone). Foreign or absent images return 404; insufficient permission returns 403. If an advertisement or advertisement request references the image as its desktop or mobile image, returns 409 without deleting the image. After DB commit the image is unavailable from listing and preview. WebP deletion is attempted after commit; storage failure is reported and the API still returns 204.`,
    requestFormat: "json",
    parameters: [
      {
        name: "imageIdentifier",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: z.void(),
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
        status: 422,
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
    path: "/images/:imageIdentifier",
    alias: "ImageOperations_getImage",
    description: `Return private WebP bytes only after fresh image_read authorization in the effective Account. Foreign or missing image identifiers return 404. No public URL, signed URL or cached shared response is issued.`,
    requestFormat: "json",
    parameters: [
      {
        name: "imageIdentifier",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: z.void(),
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
        status: 422,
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
    path: "/members",
    alias: "PrincipalManagementOperations_listMembers",
    description: `List enrolled Advertisement Principals in the current effective Account ordered by identifier, including suspended and forced-stop candidates. Unenrolled identities are excluded. Requires principal_group_manage permission and active direct membership in a corporation Account and an active executing Principal. Selection follows effective Account switching and cannot reuse the original Account&#x27;s permissions. No data is created by this read.`,
    requestFormat: "json",
    response: z
      .object({ members: z.array(PrincipalGroupMember) })
      .passthrough(),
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
  {
    method: "get",
    path: "/principal-groups",
    alias: "PrincipalManagementOperations_listPrincipalGroups",
    description: `List the current effective Account&#x27;s groups in created-at/identifier order, including Owners, Default and Administrator groups. Members and roles are ordered by identifier and scoped to the Account (system roles are included). Requires active corporation Account, direct Account membership and active Advertisement Principal and principal_group_manage permission. No arbitrary Account or Principal selection is accepted. Does not create authorization data. Empty collections are arrays.`,
    requestFormat: "json",
    response: z
      .object({ principalGroups: z.array(PrincipalGroup) })
      .passthrough(),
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
  {
    method: "patch",
    path: "/principal-groups/members",
    alias: "PrincipalManagementOperations_updatePrincipalGroupMembers",
    description: `Atomically replace only specified groups&#x27; memberships and specified Principals&#x27; statuses in the effective Account. Omitted groups and statuses are preserved. Requires fresh principal_group_manage permission and active reachable operator. Rejects foreign/missing targets with 404 and duplicate identifiers with 422. forced_stop transitions are forbidden (409), but resending the current status is allowed. Validates the complete proposed state before saving: at least one reachable active Owner-role Principal with effective management permission and no overriding Deny must remain. A successor may be granted management while the previous manager is removed/suspended in the same update. Last-manager loss returns 409 with code last_active_manager; forbidden status changes return 409 with code principal_status_change_forbidden. Does not edit roles, policies or other services.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: UpdatePrincipalGroupMembersRequest,
      },
    ],
    response: z
      .object({
        principalGroups: z.array(UpdatedPrincipalGroup),
        principalStatuses: z.array(PrincipalStatusUpdate),
      })
      .passthrough(),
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
        status: 422,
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
