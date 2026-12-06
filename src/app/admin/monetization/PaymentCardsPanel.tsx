"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Dialog } from "radix-ui";
import { Cross2Icon } from "@radix-ui/react-icons";
import {
  Elements,
  CardCvcElement,
  CardExpiryElement,
  CardNumberElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";
import { useQuery } from "@tanstack/react-query";
import { AccountSettingsPanel, AccountStatusMessage } from "@/components/Account";
import { ExternalConnectionVerification } from "@/components/User/ExternalConnectionVerification";
import { useAuthStore } from "@/gateways/auth/authStore";
import {
  hasCardPermission,
  paymentCardsApi,
  type CardFailure,
  type CardRegistrationPreparation,
  type PaymentCard,
} from "@/gateways/monetization/paymentCards";
import type { MonetizationPrincipal } from "@/gateways/monetization/monetizationPrincipal";
import {
  clearCardRecovery,
  readCardRecovery,
  saveCardRecovery,
  type CardOperation,
} from "@/gateways/monetization/cardRecovery";
import type { PaymentCardsLabels } from "@/i18n/paymentCards";
const button =
  "rounded-lg border border-stroke-subtle px-4 py-2 text-sm font-semibold disabled:opacity-50";
const primaryButton =
  "rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60";
const cardInput =
  "rounded-lg border border-stroke-subtle bg-surface-base p-4 focus-within:border-brand-primary";

type CardField = "number" | "expiry" | "cvc";
type CardFieldChange = { complete: boolean; error?: { message?: string } };
const cardBrands = new Map([
  ["amex", "American Express"],
  ["diners", "Diners Club"],
  ["discover", "Discover"],
  ["jcb", "JCB"],
  ["mastercard", "Mastercard"],
  ["unionpay", "UnionPay"],
  ["visa", "Visa"],
]);
export function PaymentCardsPanel({
  scope,
  accountIdentifier,
  principal,
  t,
  refreshAccess,
}: {
  scope: string;
  accountIdentifier: string;
  principal: MonetizationPrincipal;
  t: PaymentCardsLabels;
  refreshAccess: () => unknown;
}) {
  const sessionVersion = useAuthStore((s) => s.sessionVersion);
  const readable = hasCardPermission(
    principal,
    accountIdentifier,
    "payment_method_read",
  );
  const writable =
    hasCardPermission(
      principal,
      accountIdentifier,
      "card_registration_prepare",
    ) &&
    hasCardPermission(principal, accountIdentifier, "payment_method_register");
  const deletable = hasCardPermission(
    principal,
    accountIdentifier,
    "payment_method_delete",
  );
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<keyof PaymentCardsLabels | null>(null);
  const [pending, setPending] = useState<CardOperation | null>(null);
  const [verification, setVerification] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [stripe, setStripe] = useState<ReturnType<typeof loadStripe> | null>(
    null,
  );
  const operation = useRef({ alive: false, busy: false });
  const addButton = useRef<HTMLButtonElement>(null);
  const list = useQuery({
    queryKey: ["payment-cards", scope, sessionVersion],
    queryFn: ({ signal }) => paymentCardsApi.list(signal),
    enabled: readable && !denied,
    retry: false,
    gcTime: 0,
  });
  const listNeedsVerification = list.data?.ok === false
    && list.data.status === 401
    && list.data.code === "recent_authentication_required";
  useEffect(() => {
    const token = { alive: true, busy: false };
    operation.current = token;
    // Restore browser-only, non-secret redirect recovery after hydration.
    void Promise.resolve().then(() => {
      const recovery = readCardRecovery(scope);
      if (token.alive && recovery) {
        setPending(recovery.operation);
        setMessage("resumeDescription");
      }
    });
    return () => {
      token.alive = false;
    };
  }, [scope]);
  const failure = (result: CardFailure, fallback: keyof PaymentCardsLabels) => {
    if (
      result.status === 403 ||
      (result.status === 401 &&
        result.code !== "recent_authentication_required")
    ) {
      setDenied(true);
      setStripe(null);
      setPending(null);
      clearCardRecovery();
      setMessage("forbidden");
      void refreshAccess();
    } else if (result.code === "recent_authentication_required") {
      setVerification(true);
      setMessage(null);
    } else setMessage(fallback);
  };
  const refresh = async (committed?: "saved" | "alreadyRegistered" | "deleted") => {
    const token = operation.current;
    const result = await list.refetch();
    if (!token.alive) return;
    if (result.data?.ok) setMessage(committed ?? null);
    else if (result.data)
      failure(
        result.data,
        committed === "deleted"
          ? "deletedRefreshFailed"
          : committed === "saved"
            ? "savedRefreshFailed"
            : "failed",
      );
  };
  const run = async (action: CardOperation) => {
    const token = operation.current;
    if (
      !token.alive ||
      token.busy ||
      denied ||
      !readable ||
      (action.kind === "delete" ? !deletable : !writable)
    )
      return;
    setMessage(null);
    setPending(null);
    setDeleting(null);
    setVerification(false);
    if (action.kind === "prepare") {
      clearCardRecovery();
      const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
      if (!key?.startsWith("pk_")) {
        setMessage("unconfigured");
        return;
      }
      setStripe(loadStripe(key).catch(() => {
        if (token.alive) setMessage("stripeFailed");
        return null;
      }));
      return;
    }
    token.busy = true;
    setBusy(true);
    if (action.kind === "complete") setStripe(null);
    const result = action.kind === "complete"
      ? await paymentCardsApi.complete(action.identifier)
      : await paymentCardsApi.delete(action.identifier);
    if (!token.alive) return;
    if (!result.ok) {
      token.busy = false;
      setBusy(false);
      if (action.kind === "complete" || result.code === "recent_authentication_required") {
        setPending(action);
      } else {
        clearCardRecovery();
      }
      failure(
        result,
        action.kind === "complete" ? "completionFailed" : "failed",
      );
      return;
    }
    clearCardRecovery();
    await refresh(action.kind === "delete" ? "deleted" : "saved");
    if (token.alive) {
      token.busy = false;
      setBusy(false);
    }
  };
  // Never render cached private cards after an auth failure or a revoked read grant.
  const listDenied =
    !listNeedsVerification && !list.data?.ok
    && (list.data?.status === 401 || list.data?.status === 403);
  if (!readable) return null;
  if (denied || listDenied)
    return (
      <AccountSettingsPanel aria-label={t.title} title={t.title}>
        <AccountStatusMessage className="mt-5" variant="error">
          {t.forbidden}
        </AccountStatusMessage>
      </AccountSettingsPanel>
    );
  if (verification || listNeedsVerification) {
    return (
      <AccountSettingsPanel aria-label={t.title} title={t.title}>
        <div className="mt-5 space-y-4">
          <ExternalConnectionVerification
            verificationMessage={t.stepUpRequired}
            returnTo="payment-cards"
            beforeRedirect={() => !pending || saveCardRecovery(scope, pending)}
            onVerified={async () => {
              const token = operation.current;
              const result = await list.refetch();
              if (!token.alive) return;
              setVerification(false);
              if (result.data?.ok && pending) await run(pending);
            }}
          />
        </div>
      </AccountSettingsPanel>
    );
  }
  const cards = list.data?.ok ? list.data.data.paymentMethods : [];
  const cardToDelete = deleting ? cards.find((card) => card.paymentMethodIdentifier === deleting) : null;
  const listError = !list.isPending && !list.data?.ok
    ? message === "savedRefreshFailed" || message === "deletedRefreshFailed"
      ? message
      : "failed"
    : null;
  const messageVariant = message === "saved" || message === "alreadyRegistered" || message === "deleted"
    ? "success"
    : message === "resumeDescription" || message === "cancelled"
      ? "warning"
      : "error";
  return (
    <AccountSettingsPanel
      aria-label={t.title}
      title={t.title}
      action={writable ? (
        <button
          ref={addButton}
          type="button"
          className={primaryButton}
          disabled={busy || !!stripe || !!pending || list.isFetching || !list.data?.ok}
          onClick={() => void run({ kind: "prepare" })}
        >
          {t.add}
        </button>
      ) : null}
    >
      <div className="mt-5 space-y-4">
        {list.isPending ? (
          <p role="status">{t.loading}</p>
        ) : listError ? (
          <AccountStatusMessage
            action={
              <button
                type="button"
                className="mt-3 rounded-lg border border-status-danger px-4 py-2 transition hover:bg-status-danger/10 disabled:opacity-60"
                disabled={busy || list.isFetching}
                onClick={() => void refresh()}
              >
                {t.retry}
              </button>
            }
            variant="error"
          >
            {t[listError]}
          </AccountStatusMessage>
        ) : cards.length === 0 ? (
          <AccountStatusMessage variant="empty">{t.empty}</AccountStatusMessage>
        ) : (
          <ul className="space-y-3">
            {cards.map((card) => (
              <li
                key={card.paymentMethodIdentifier}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-stroke-subtle p-3 sm:gap-3 sm:p-4"
              >
                <SavedCardDetails card={card} expiryLabel={t.expiry} />
                {card.isDefault || deletable ? (
                  <div className="flex items-center gap-2 whitespace-nowrap sm:gap-3">
                    {card.isDefault ? (
                      <span className="rounded-full border border-brand-primary/20 bg-brand-primary/10 px-2 py-0.5 text-xs font-semibold text-brand-primary">
                        {t.defaultCard}
                      </span>
                    ) : null}
                    {deletable ? (
                      <button
                        type="button"
                        className={button}
                        disabled={busy || !!stripe || !!pending}
                        onClick={() => {
                          setMessage(null);
                          setDeleting(card.paymentMethodIdentifier);
                        }}
                      >
                        {t.remove}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {message && message !== listError && !(stripe && message === "stripeFailed") ? (
          <AccountStatusMessage variant={messageVariant}>{t[message]}</AccountStatusMessage>
        ) : null}
        {pending && list.data?.ok ? (
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className={button}
              onClick={() => void run(pending)}
            >
              {pending.kind === "complete" ? t.retryCompletion : t.resume}
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                setPending(null);
                clearCardRecovery();
                setMessage("cancelled");
              }}
            >
              {t.cancel}
            </button>
          </div>
        ) : null}
        {writable && stripe ? (
          <Elements stripe={stripe}>
            <SecureCardForm
              t={t}
              disabled={busy}
              stripeLoadFailed={message === "stripeFailed"}
              isCurrent={() => operation.current.alive && !denied}
              onComplete={(identifier) => run({ kind: "complete", identifier })}
              onAlreadyRegistered={async () => {
                setStripe(null);
                await refresh("alreadyRegistered");
              }}
              onPrepareFailure={(result) => {
                setStripe(null);
                if (result.code === "recent_authentication_required") {
                  setPending({ kind: "prepare" });
                }
                failure(result, "failed");
              }}
              onClose={() => {
                setStripe(null);
                setMessage(null);
              }}
              onCloseAutoFocus={(event) => {
                const trigger = addButton.current;
                if (trigger && !trigger.disabled) {
                  event.preventDefault();
                  trigger.focus();
                }
              }}
            />
          </Elements>
        ) : null}
        {deletable && cardToDelete ? (
          <Dialog.Root
            open
            onOpenChange={(open) => {
              if (!open) setDeleting(null);
            }}
          >
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
              <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-xl border border-stroke-subtle bg-surface-raised p-5 shadow-xl">
                <Dialog.Title className="text-xl font-semibold">{t.deleteTitle}</Dialog.Title>
                <Dialog.Description asChild>
                  <div className="rounded-lg border border-stroke-subtle bg-surface-base p-3">
                    <SavedCardDetails card={cardToDelete} expiryLabel={t.expiry} />
                  </div>
                </Dialog.Description>
                <div className="flex flex-wrap justify-end gap-2">
                  <Dialog.Close asChild>
                    <button type="button" autoFocus className={button}>
                      {t.cancel}
                    </button>
                  </Dialog.Close>
                  <button
                    type="button"
                    className="rounded-lg bg-status-danger px-4 py-2 text-sm font-semibold text-surface-raised transition hover:brightness-105"
                    onClick={() =>
                      void run({ kind: "delete", identifier: cardToDelete.paymentMethodIdentifier })
                    }
                  >
                    {t.remove}
                  </button>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        ) : null}
      </div>
    </AccountSettingsPanel>
  );
}
function SavedCardDetails({ card, expiryLabel }: {
  card: PaymentCard;
  expiryLabel: string;
}) {
  const brand = card.brand?.toLowerCase() ?? "";
  const brandLabel = cardBrands.get(brand);
  return (
    <div className="flex min-w-0 items-center gap-3">
      {brandLabel ? (
        <Image
          src={`/payment-brands/${brand}.svg`}
          alt={brandLabel}
          width={44}
          height={29}
          className="shrink-0"
          unoptimized
        />
      ) : null}
      <div className="min-w-0">
        <p className="tabular-nums">
          {brandLabel ? null : card.brand && `${card.brand} `}
          •••• {card.last4 && /^\d{4}$/.test(card.last4) ? card.last4 : "—"}
        </p>
        <p className="text-sm">
          {expiryLabel}: {card.expMonth ?? "—"}/{card.expYear ?? "—"}
        </p>
      </div>
    </div>
  );
}

function SecureCardForm({
  t,
  disabled,
  stripeLoadFailed,
  isCurrent,
  onComplete,
  onAlreadyRegistered,
  onPrepareFailure,
  onClose,
  onCloseAutoFocus,
}: {
  t: PaymentCardsLabels;
  disabled: boolean;
  stripeLoadFailed: boolean;
  isCurrent: () => boolean;
  onComplete: (identifier: string) => unknown;
  onAlreadyRegistered: () => unknown;
  onPrepareFailure: (failure: CardFailure) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [fields, setFields] = useState<Partial<Record<CardField, CardFieldChange>>>({});
  const [loadFailed, setLoadFailed] = useState(false);
  const [confirmationFailed, setConfirmationFailed] = useState(false);
  const [cardOptions] = useState(() => {
    const theme = getComputedStyle(document.documentElement);
    return {
      style: {
        base: {
          color: theme.getPropertyValue("--text-strong").trim(),
          fontSize: "16px",
          "::placeholder": { color: theme.getPropertyValue("--text-muted").trim() },
        },
        invalid: { color: theme.getPropertyValue("--status-danger").trim() },
      },
    };
  });
  const preparation = useRef<Extract<CardRegistrationPreparation, { clientSecret: string }> | null>(null);
  const lock = useRef(false);
  const alive = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const changeField = (field: CardField, { complete, error }: CardFieldChange) => {
    if (!lock.current) preparation.current = null;
    setFields((current) => ({ ...current, [field]: { complete, error: error && { message: error.message } } }));
  };
  const inputOptions = { ...cardOptions, disabled: busy || disabled };
  const allFieldsComplete = fields.number?.complete && fields.expiry?.complete && fields.cvc?.complete;
  const fieldError = fields.number?.error?.message ?? fields.expiry?.error?.message ?? fields.cvc?.error?.message;
  const submit = async () => {
    if (!stripe || !elements || !allFieldsComplete || lock.current || disabled || !isCurrent())
      return;
    const card = elements.getElement("cardNumber");
    if (!card) return;
    lock.current = true;
    setBusy(true);
    setConfirmationFailed(false);
    await Promise.resolve()
      .then(async () => {
        if (!preparation.current) {
          const paymentMethod = await stripe.createPaymentMethod({ type: "card", card });
          if (!alive.current || !isCurrent()) return;
          if (paymentMethod.error || !paymentMethod.paymentMethod) {
            setConfirmationFailed(true);
            return;
          }

          const prepared = await paymentCardsApi.prepare(paymentMethod.paymentMethod.id);
          if (!alive.current || !isCurrent()) return;
          if (!prepared.ok) {
            onPrepareFailure(prepared);
            return;
          }
          if ("registrationResult" in prepared.data) {
            await onAlreadyRegistered();
            return;
          }
          // Retry confirmation of the same card while this form stays open.
          preparation.current = prepared.data;
        }

        const { clientSecret, setupIntentIdentifier } = preparation.current;
        const result = await stripe.confirmCardSetup(clientSecret);
        if (!alive.current || !isCurrent()) return;
        if (!result.error && result.setupIntent?.status === "succeeded" && result.setupIntent.id === setupIntentIdentifier) {
          await onComplete(setupIntentIdentifier);
        } else {
          setConfirmationFailed(true);
        }
      })
      .catch(() => {
        if (alive.current && isCurrent()) setConfirmationFailed(true);
      })
      .finally(() => {
        lock.current = false;
        if (alive.current) setBusy(false);
      });
  };
  return (
    <Dialog.Root open modal={false} onOpenChange={(open) => {
      if (!open && !lock.current && !disabled) onClose();
    }}>
      <Dialog.Portal>
        {/* Stripe can open a separate 3DS dialog outside this portal. */}
        <div aria-hidden="true" className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          aria-modal={busy ? undefined : true}
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 space-y-5 overflow-y-auto rounded-xl border border-stroke-subtle bg-surface-raised p-5 shadow-xl"
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="text-xl font-semibold">{t.add}</Dialog.Title>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label={t.close}
                disabled={busy || disabled}
                className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-surface-base disabled:opacity-50"
              >
                <Cross2Icon aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <fieldset className="col-span-2 min-w-0">
              <legend className="mb-2 text-sm font-semibold">{t.cardNumber}</legend>
              <CardNumberElement
                className={cardInput}
                options={{ ...inputOptions, showIcon: true }}
                onChange={(event) => changeField("number", event)}
                onLoadError={() => setLoadFailed(true)}
              />
            </fieldset>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">{t.expiry}</legend>
              <CardExpiryElement
                className={cardInput}
                options={inputOptions}
                onChange={(event) => changeField("expiry", event)}
              />
            </fieldset>
            <fieldset className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">{t.securityCode}</legend>
              <CardCvcElement
                className={cardInput}
                options={inputOptions}
                onChange={(event) => changeField("cvc", event)}
              />
            </fieldset>
          </div>
          {fieldError ? <p role="alert" className="text-sm text-status-danger">{fieldError}</p> : null}
          {stripeLoadFailed || loadFailed || confirmationFailed ? (
            <AccountStatusMessage variant="error">{t.stripeFailed}</AccountStatusMessage>
          ) : null}
          <div className="flex justify-end">
            <button
              type="button"
              className={primaryButton}
              disabled={!stripe || !elements || !allFieldsComplete || busy || disabled || loadFailed || stripeLoadFailed}
              onClick={() => void submit()}
            >
              {busy || disabled ? t.busy : t.save}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
