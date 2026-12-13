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
const BankAccountSummary = z
  .object({
    payoutAccountIdentifier: KPool_Common_Uuid.uuid(),
    bankName: z.string().nullable(),
    last4: z.string().max(4).nullable(),
    currency: z.string().nullable(),
    isDefault: z.boolean(),
  })
  .passthrough();
const SellerOnboardingCountryCode = z.string();
const BankAccounts = z
  .object({
    canReceivePayout: z.boolean(),
    bankAccounts: z.array(BankAccountSummary),
    onboardingCountryCodes: z.array(SellerOnboardingCountryCode).optional(),
  })
  .passthrough();
const OnboardSellerRequestBody = z
  .object({ countryCode: SellerOnboardingCountryCode })
  .passthrough();
const SellerOnboardingSummary = z
  .object({ onboardingUrl: z.string() })
  .passthrough();
const InvoiceLineRequestItem = z
  .object({
    description: z.string(),
    unitPriceAmount: z.number().int(),
    quantity: z.number().int(),
  })
  .passthrough();
const CurrencyCode = z.enum(["JPY", "USD", "KRW"]);
const InvoiceTaxLineRequestItem = z
  .object({ label: z.string(), rate: z.number().int(), inclusive: z.boolean() })
  .passthrough();
const CreateInvoiceRequestBody = z
  .object({
    orderIdentifier: KPool_Common_Uuid,
    buyerMonetizationAccountIdentifier: KPool_Common_Uuid,
    lines: z.array(InvoiceLineRequestItem),
    shippingCostAmount: z.number().int(),
    currency: CurrencyCode,
    discountPercentage: z.number().int().nullish(),
    discountCode: z.string().nullish(),
    taxLines: z.array(InvoiceTaxLineRequestItem).nullish(),
    sellerCountry: z.string(),
    sellerRegistered: z.boolean(),
    qualifiedInvoiceRequired: z.boolean(),
    buyerCountry: z.string(),
    buyerIsBusiness: z.boolean(),
    paidByCard: z.boolean(),
    registrationNumber: z.string().nullish(),
  })
  .passthrough();
const InvoiceStatus = z.string();
const KPool_Common_Timestamp = z.string();
const InvoiceSummary = z
  .object({
    invoiceIdentifier: KPool_Common_Uuid,
    orderIdentifier: KPool_Common_Uuid,
    buyerMonetizationAccountIdentifier: KPool_Common_Uuid,
    subtotal: z.number().int(),
    discountAmount: z.number().int(),
    taxAmount: z.number().int(),
    total: z.number().int(),
    currency: CurrencyCode,
    status: InvoiceStatus,
    issuedAt: KPool_Common_Timestamp,
    dueDate: KPool_Common_Timestamp,
    paidAt: KPool_Common_Timestamp.nullish(),
  })
  .passthrough();
const RecordPaymentRequestBody = z
  .object({ paymentIdentifier: KPool_Common_Uuid })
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
const RegisterPaymentMethodRequestBody = z
  .object({
    setupIntentIdentifier: z
      .string()
      .max(255)
      .regex(/^seti_[A-Za-z0-9]+$/),
  })
  .passthrough();
const PaymentMethodType = z.literal("card");
const PaymentMethodSummary = z
  .object({
    paymentMethodIdentifier: KPool_Common_Uuid,
    type: PaymentMethodType,
    brand: z.string().nullish(),
    last4: z.string().nullish(),
    expMonth: z.number().int().nullish(),
    expYear: z.number().int().nullish(),
    isDefault: z.boolean(),
    status: z.enum(["active", "inactive"]),
    archivedAt: z.string().datetime({ offset: true }).nullable(),
  })
  .passthrough();
const PrepareCardRegistrationRequestBody = z
  .object({
    paymentMethodIdentifier: z
      .string()
      .max(255)
      .regex(/^pm_[A-Za-z0-9]{7,}$/),
  })
  .passthrough();
const CardRegistrationPreparation = z
  .object({
    setupIntentIdentifier: z.string().regex(/^seti_[A-Za-z0-9]+$/),
    clientSecret: z.string().min(1),
  })
  .passthrough();
const PrepareCardRegistrationConflictProblem = z
  .object({
    type: z.string().optional(),
    status: z.number().int().optional(),
    title: z.string().optional(),
    detail: z.string().optional(),
    instance: z.string().optional(),
    code: z.enum([
      "payment_method_already_exists",
      "card_registration_rejected",
    ]),
  })
  .passthrough();
const ArchivedPaymentMethodSummary = z
  .object({
    paymentMethodIdentifier: KPool_Common_Uuid.uuid(),
    type: PaymentMethodType,
    brand: z.string().nullable(),
    last4: z.string().nullable(),
    archivedAt: z.string().datetime({ offset: true }),
  })
  .passthrough();
const AuthorizePaymentRequestBody = z
  .object({
    orderId: KPool_Common_Uuid,
    buyerMonetizationAccountId: KPool_Common_Uuid,
    amount: z.number().int(),
    currency: CurrencyCode,
    paymentMethodId: KPool_Common_Uuid,
  })
  .passthrough();
const PaymentStatus = z.enum([
  "pending",
  "authorized",
  "captured",
  "partially_refunded",
  "refunded",
  "failed",
]);
const PaymentSummary = z
  .object({
    paymentId: KPool_Common_Uuid,
    orderIdentifier: KPool_Common_Uuid,
    buyerMonetizationAccountIdentifier: KPool_Common_Uuid,
    amount: z.number().int(),
    currency: CurrencyCode,
    paymentMethodIdentifier: KPool_Common_Uuid,
    status: PaymentStatus,
    createdAt: KPool_Common_Timestamp,
    authorizedAt: KPool_Common_Timestamp.nullish(),
    capturedAt: KPool_Common_Timestamp.nullish(),
    failedAt: KPool_Common_Timestamp.nullish(),
    failureReason: z.string().nullish(),
    refundedAmount: z.number().int(),
    refundedCurrency: CurrencyCode,
    lastRefundedAt: KPool_Common_Timestamp.nullish(),
    lastRefundReason: z.string().nullish(),
  })
  .passthrough();
const AuthorizedPaymentSummary = PaymentSummary;
const RefundPaymentRequestBody = z
  .object({
    refundAmount: z.number().int(),
    refundCurrency: CurrencyCode,
    reason: z.string(),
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
        "payment_method_register",
        "card_registration_prepare",
        "payment_method_read",
        "payment_method_delete",
        "bank_account_manage",
      ])
    ),
    resourceTypes: z.array(
      z.enum(["principal_group", "payment_method", "bank_account"])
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
const PaidAmountRequestItem = z
  .object({ amount: z.number().int(), currency: CurrencyCode })
  .passthrough();
const KPool_Common_DateString = z.string();
const SettleRevenueRequestBody = z
  .object({
    settlementScheduleId: KPool_Common_Uuid,
    paidAmounts: z.array(PaidAmountRequestItem),
    gatewayFeeRate: z.number().int(),
    platformFeeRate: z.number().int(),
    fixedFeeAmount: z.number().int().nullish(),
    fixedFeeCurrency: CurrencyCode.nullish(),
    periodStart: KPool_Common_DateString,
    periodEnd: KPool_Common_DateString,
  })
  .passthrough();
const SettlementStatus = z.enum(["pending", "processing", "paid", "failed"]);
const TransferStatus = z.enum(["pending", "sent", "failed"]);
const SettlementResultSummary = z
  .object({
    settlementBatchIdentifier: KPool_Common_Uuid,
    monetizationAccountIdentifier: KPool_Common_Uuid,
    currency: CurrencyCode,
    grossAmount: z.number().int(),
    feeAmount: z.number().int(),
    netAmount: z.number().int(),
    status: SettlementStatus,
    periodStart: KPool_Common_Timestamp,
    periodEnd: KPool_Common_Timestamp,
    transferIdentifier: KPool_Common_Uuid,
    transferStatus: TransferStatus,
  })
  .passthrough();
const AccountHolderType = z.enum(["individual", "company"]);
const KPool_Common_PrincipalStatusConflictProblem = KPool_Common_ProblemDetails;
const MonetizationCapability = z.enum(["purchase", "sell", "receive_payout"]);

export const schemas = {
  KPool_Common_Uuid,
  PrincipalSummary,
  KPool_Common_ProblemDetails,
  BankAccountSummary,
  SellerOnboardingCountryCode,
  BankAccounts,
  OnboardSellerRequestBody,
  SellerOnboardingSummary,
  InvoiceLineRequestItem,
  CurrencyCode,
  InvoiceTaxLineRequestItem,
  CreateInvoiceRequestBody,
  InvoiceStatus,
  KPool_Common_Timestamp,
  InvoiceSummary,
  RecordPaymentRequestBody,
  PrincipalGroupMember,
  RegisterPaymentMethodRequestBody,
  PaymentMethodType,
  PaymentMethodSummary,
  PrepareCardRegistrationRequestBody,
  CardRegistrationPreparation,
  PrepareCardRegistrationConflictProblem,
  ArchivedPaymentMethodSummary,
  AuthorizePaymentRequestBody,
  PaymentStatus,
  PaymentSummary,
  AuthorizedPaymentSummary,
  RefundPaymentRequestBody,
  PrincipalGroup,
  PrincipalGroupMembersUpdate,
  PrincipalStatusUpdate,
  UpdatePrincipalGroupMembersRequest,
  UpdatedPrincipalGroup,
  PrincipalConditionClause,
  PrincipalPolicyStatement,
  PrincipalPolicySummary,
  PrincipalSnapshot,
  PaidAmountRequestItem,
  KPool_Common_DateString,
  SettleRevenueRequestBody,
  SettlementStatus,
  TransferStatus,
  SettlementResultSummary,
  AccountHolderType,
  KPool_Common_PrincipalStatusConflictProblem,
  MonetizationCapability,
};

const endpoints = makeApi([
  {
    method: "post",
    path: "/activation",
    alias: "ActivationOperations_activateMonetization",
    description: `Explicitly enable Monetization for the original authenticated identity and current effective Account. No identity or account input is accepted. Requires active direct membership. Creates an account-level monetization record with purchase capability when one does not exist. All members join Default with General; Account Owners also join Owners with Owner. Duplicate enrollment returns 409 without restoring status or permissions. Does not enable payment, billing or settlement APIs.`,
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
    path: "/bank-accounts",
    alias: "BankAccountQueries_getBankAccounts",
    description: `Read masked banks and payout capability for the effective Account. Requires active reachable Principal, bank_account_manage permission, and session-bound recent authentication (401 recent_authentication_required). If there are no active synchronized bank accounts, bankAccounts is empty. No holder name, full bank number or Stripe identifiers are returned. Bank account status is read from synchronized state; a Stripe redirect does not complete registration.`,
    requestFormat: "json",
    response: BankAccounts,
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
    path: "/bank-accounts/management-links",
    alias: "BankAccountLinkOperations_createBankAccountManagementLink",
    description: `Issue a fresh single-use Express Dashboard Login Link for the connected Account bound to the session&#x27;s effective Monetization Account. Same fresh authorization and session-bound recent authentication as onboarding, including reissuance after expiry/use. No target ID, redirect URL, or bank data is accepted. Returns 403 for denied access, 401 recent_authentication_required before Stripe for invalid step-up, and 409 if no connected Account exists. Navigate to payout bank settings inside Stripe; available change/delete operations depend on Stripe&#x27;s Japanese Account conditions. Link is not stored or logged.`,
    requestFormat: "json",
    response: z.object({ managementUrl: z.string() }).passthrough(),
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
    method: "post",
    path: "/bank-accounts/onboarding-links",
    alias: "BankAccountLinkOperations_onboardSeller",
    description: `Start or resume Express onboarding for the session&#x27;s effective Monetization Account. Requires active reachable Principal, bank_account_manage permission (Owner by default), and recent authentication within 10 minutes in the same login session. Unauthorized permission/access returns 403, missing/expired recent authentication returns 401 with code recent_authentication_required; neither calls Stripe. Every issuance rechecks authorization. Target Account and connected Account IDs cannot be selected by the caller. Return and refresh URLs are server-managed FRONTEND_URL + /admin/monetization/bank-accounts; refresh returns to that screen to request another link with the same checks, never automatically reissues via GET. Links are not cached or logged. Stripe handles authentication and bank modification/deletion after navigation.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: OnboardSellerRequestBody,
      },
    ],
    response: z.object({ onboardingUrl: z.string() }).passthrough(),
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
    method: "post",
    path: "/invoices",
    alias: "MonetizationBillingOperations_createInvoice",
    description: `Create an invoice for an order.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: CreateInvoiceRequestBody,
      },
    ],
    response: InvoiceSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
    method: "post",
    path: "/invoices/:invoiceId/record-payment",
    alias: "MonetizationBillingOperations_recordPayment",
    description: `Record a captured payment against an invoice.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RecordPaymentRequestBody,
      },
      {
        name: "invoiceId",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: InvoiceSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
    path: "/members",
    alias: "PrincipalManagementOperations_listMembers",
    description: `List enrolled Monetization Principals in the current effective Account ordered by identifier, including suspended and forced-stop candidates. Unenrolled identities are excluded. Requires principal_group_manage permission and an active executing Principal and Account. Selection follows effective Account switching and cannot reuse the original Account&#x27;s permissions. No data is created by this read.`,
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
    method: "post",
    path: "/payment-methods",
    alias: "PaymentMethodOperations_registerPaymentMethod",
    description: `Complete a successful Stripe setup. Requires payment_method_register permission and recent authentication. Stripe success, off-session usage, Customer and attached card are rechecked server-side. Non-success/foreign/detached methods return 409 code card_registration_rejected. Repeating completion for the same active card returns the same internal ID (200). First card becomes default. On 503 retry this completion; never submit PAN/CVC or clientSecret. Refresh recent authentication and retry on 401 recent_authentication_required.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z
          .object({
            setupIntentIdentifier: z
              .string()
              .max(255)
              .regex(/^seti_[A-Za-z0-9]+$/),
          })
          .passthrough(),
      },
    ],
    response: PaymentMethodSummary,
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
    path: "/payment-methods",
    alias: "PaymentMethodOperations_listPaymentMethods",
    description: `List only current cards for the effective Account, ordered by internal ID. Requires an active reachable Principal with payment_method_read permission. Empty registration is paymentMethods: []. Archive rows are excluded. Requires session-bound recent authentication (401 code recent_authentication_required).`,
    requestFormat: "json",
    response: z
      .object({ paymentMethods: z.array(PaymentMethodSummary) })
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
    path: "/payment-methods/:paymentMethodIdentifier",
    alias: "PaymentMethodOperations_getPaymentMethod",
    description: `Resolve a past payment&#x27;s unchanged internal payment-method ID from current data or deletion archive in the effective Account. Requires payment_method_read permission. Foreign/missing IDs return 404. archivedAt records when card information was archived, not when a payment occurred. Archive records cannot be used for new payments.`,
    requestFormat: "json",
    parameters: [
      {
        name: "paymentMethodIdentifier",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: z.union([PaymentMethodSummary, ArchivedPaymentMethodSummary]),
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
    method: "delete",
    path: "/payment-methods/:paymentMethodIdentifier",
    alias: "PaymentMethodOperations_deletePaymentMethod",
    description: `Detach and archive one card, then delete current data atomically in an Action-owned DB transaction. Requires payment_method_delete permission and recent authentication. Last card may be deleted. Deleting the default promotes the lowest-ID remaining active card; no default remains when none is active. External detach is not atomic with DB: on 503/500 retry the same DELETE; already detached cards proceed to archive, and an already archived ID in this Account returns 204. Foreign/missing IDs return 404; a card attached to a different Customer returns 409. No primary-selection API is added.`,
    requestFormat: "json",
    parameters: [
      {
        name: "paymentMethodIdentifier",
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
    method: "post",
    path: "/payment-methods/setup-intents",
    alias: "PaymentMethodOperations_prepareCardRegistration",
    description: `Compare a new unattached Stripe PaymentMethod against cards in the effective Account before creating a card-only off-session SetupIntent. Requires card_registration_prepare permission and recent authentication. Only the PaymentMethod identifier is accepted. A duplicate returns 409 with code payment_method_already_exists without creating a SetupIntent. Otherwise use the returned clientSecret only with Stripe.js.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: z
          .object({
            paymentMethodIdentifier: z
              .string()
              .max(255)
              .regex(/^pm_[A-Za-z0-9]{7,}$/),
          })
          .passthrough(),
      },
    ],
    response: CardRegistrationPreparation,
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
        schema: PrepareCardRegistrationConflictProblem,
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
    method: "post",
    path: "/payments/:paymentId/capture",
    alias: "MonetizationPaymentOperations_capturePayment",
    description: `Capture a previously authorized payment.`,
    requestFormat: "json",
    parameters: [
      {
        name: "paymentId",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: PaymentSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
    method: "post",
    path: "/payments/:paymentId/refund",
    alias: "MonetizationPaymentOperations_refundPayment",
    description: `Refund a captured payment.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: RefundPaymentRequestBody,
      },
      {
        name: "paymentId",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: PaymentSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
    method: "post",
    path: "/payments/authorize",
    alias: "MonetizationPaymentOperations_authorizePayment",
    description: `Authorize a payment for an order.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: AuthorizePaymentRequestBody,
      },
    ],
    response: AuthorizedPaymentSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
    path: "/principal-groups",
    alias: "PrincipalManagementOperations_listPrincipalGroups",
    description: `List the current effective Account&#x27;s groups in created-at/identifier order, including Owners and Default groups. Members and roles are ordered by identifier and scoped to the Account (system roles are included). Requires active Account/Account Principal/Monetization Principal and principal_group_manage permission. No arbitrary Account or Principal selection is accepted. Does not create authorization data. Empty collections are arrays.`,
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
    description: `Atomically replace only specified groups&#x27; memberships and specified Principals&#x27; statuses in the effective Account. Omitted groups and statuses are preserved. Requires fresh principal_group_manage permission and active reachable operator. Rejects foreign/missing targets with 404 and duplicate identifiers with 422. forced_stop transitions are forbidden (409), but resending the current status is allowed. Validates the complete proposed state before saving: at least one reachable active Owner-role Principal with effective management permission and no overriding Deny must remain. A successor may be granted management while the previous manager is removed/suspended in the same update. Last-manager loss returns 409 with code last_active_manager; forbidden status changes return 409 with code principal_status_change_forbidden. Changes invalidate Identity/Account authorization context after commit. Does not enable business payment APIs.`,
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
    description: `Return the original authenticated identity&#x27;s Monetization principal for the current effective Account. No arbitrary account selection is accepted. Returns 404 when not enabled. Account, Account Principal and Monetization Principal suspension does not prevent reading this snapshot. Does not require group management permissions.`,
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
  {
    method: "post",
    path: "/settlements/settle-revenue",
    alias: "MonetizationSettlementOperations_settleRevenue",
    description: `Create a settlement batch and transfer from paid amounts.`,
    requestFormat: "json",
    parameters: [
      {
        name: "body",
        type: "Body",
        schema: SettleRevenueRequestBody,
      },
    ],
    response: SettlementResultSummary,
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
    method: "post",
    path: "/transfers/:transferId/execute",
    alias: "MonetizationSettlementOperations_executeTransfer",
    description: `Execute a pending transfer.`,
    requestFormat: "json",
    parameters: [
      {
        name: "transferId",
        type: "Path",
        schema: z.string().uuid(),
      },
    ],
    response: z.array(z.unknown()),
    errors: [
      {
        status: 401,
        description: `Access is unauthorized.`,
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
]);

export const monetizationApi = new Zodios(endpoints);

export function createApiClient(baseUrl: string, options?: ZodiosOptions) {
  return new Zodios(baseUrl, endpoints, options);
}
