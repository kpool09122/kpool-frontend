"use client";
import { useScopedMutation } from "../useScopedMutation";
import { useRedirectRecovery } from "./useRedirectRecovery";
import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AccountSettingsPanel,
  AccountStatusMessage,
} from "@/components/Account";
import { ExternalConnectionVerification } from "@/components/User/ExternalConnectionVerification";
import {
  bankAccountsApi,
  hasBankPermission,
  onboardingRequestSchema,
} from "@/gateways/monetization/bankAccounts";
import {
  clearBankRecovery,
  readBankRecovery,
  saveBankRecovery,
  type BankOperation,
} from "@/gateways/monetization/bankRecovery";
import type { BankFailure } from "@/gateways/monetization/bankAccounts";
import type { MonetizationPrincipal } from "@/gateways/monetization/monetizationPrincipal";
import type { BankAccountsLabels } from "@/i18n/bankAccounts";
import type { Locale } from "@/i18n/locales";
import { getCountryLabel, isCountryCodeOption } from "@/utils/countryOptions";
import { BankAccountLogo } from "./BankAccountLogo";
const primaryButton =
  "rounded-lg bg-brand-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60";
const navigateToStripe = (url: string) => window.location.assign(url);
export function BankAccountsPanel({
  scope,
  recoveryScope = scope,
  accountIdentifier,
  principal,
  locale,
  t,
  refreshAccess,
  navigate = navigateToStripe,
}: {
  scope: string;
  recoveryScope?: string;
  accountIdentifier: string;
  principal: MonetizationPrincipal;
  locale: Locale;
  t: BankAccountsLabels;
  refreshAccess: () => unknown;
  navigate?: (url: string) => void;
}) {
  const allowed = hasBankPermission(principal, accountIdentifier);
  const countryHintId = useId();
  const onboardingFormId = useId();
  const [countryCode, setCountryCode] = useState("");
  const [denied, setDenied] = useState(false);
  const [verification, setVerification] = useState(false);
  const { pending, setPending, restored } = useRedirectRecovery("bank", recoveryScope, readBankRecovery);
  const [feedback, setMessage] = useState<keyof BankAccountsLabels | null>(null);
  const list = useQuery({
    queryKey: ["bank-accounts", scope],
    queryFn: ({ signal }) => bankAccountsApi.list(signal),
    enabled: allowed && !denied,
    retry: false,
    gcTime: 0,
  });
  const message = feedback ?? (restored ? "resume" : null);
  const needsVerification =
    list.data?.ok === false &&
    list.data.status === 401 &&
    list.data.code === "recent_authentication_required";
  const listDenied =
    list.data?.ok === false &&
    !needsVerification &&
    (list.data.status === 401 || list.data.status === 403);
  const failure = (
    result: BankFailure,
    fallback: keyof BankAccountsLabels = "failed",
  ) => {
    if (
      result.status === 401 &&
      result.code === "recent_authentication_required"
    ) {
      setVerification(true);
      setMessage(null);
    } else if (result.status === 401 || result.status === 403) {
      setDenied(true);
      setPending(null);
      clearBankRecovery();
      setMessage(null);
      void refreshAccess();
    } else setMessage(fallback);
  };
  const { run, runAsync, isPending: busy } = useScopedMutation(async (signal, action: BankOperation | "verify") => {
    if (denied || !allowed || listDenied) return;
    let latest = list.data;
    if (action === "verify") {
      const result = await list.refetch();
      if (signal.aborted) return;
      setVerification(false);
      latest = result.data;
      if (!latest?.ok) {
        if (latest) failure(latest);
        return;
      }
    }
    const kind = action === "verify" ? pending : action;
    if (!kind) return;
    const body = onboardingRequestSchema.safeParse({ countryCode });
    if (
      kind === "onboarding" &&
      (!body.success || !latest?.ok || !latest.data.onboardingCountryCodes?.includes(countryCode))
    ) {
      setMessage("invalidForm");
      return;
    }
    setMessage(null);
    setVerification(false);
    setPending(null);
    clearBankRecovery();
    const result =
      kind === "onboarding" && body.success
        ? await bankAccountsApi.onboarding(body.data)
        : await bankAccountsApi.management();
    if (signal.aborted) return;
    if (!result.ok) {
      if (
        result.status === 401 &&
        result.code === "recent_authentication_required"
      )
        setPending(kind);
      failure(
        result,
        kind === "management" ? "managementUnavailable" : "failed",
      );
      return;
    }
    navigate(
      "onboardingUrl" in result.data
        ? result.data.onboardingUrl
        : result.data.managementUrl,
    );
  });
  if (!allowed) return null;
  if (denied || listDenied)
    return (
      <AccountSettingsPanel title={t.title} aria-label={t.title}>
        <AccountStatusMessage variant="error">
          {t.forbidden}
        </AccountStatusMessage>
      </AccountSettingsPanel>
    );
  if (verification || needsVerification)
    return (
      <AccountSettingsPanel title={t.title} aria-label={t.title}>
        <div className="mt-5">
          <ExternalConnectionVerification
            returnTo="bank-accounts"
            verificationMessage={t.stepUp}
            beforeRedirect={() =>
              !pending || saveBankRecovery(recoveryScope, pending)
            }
            onVerified={() => runAsync("verify")}
          />
        </div>
      </AccountSettingsPanel>
    );
  const data = list.data?.ok ? list.data.data : null;
  const countryOptions = (data?.onboardingCountryCodes ?? [])
    .filter(isCountryCodeOption)
    .map((code) => ({ code, label: getCountryLabel(code, locale) }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  const canRegister =
    data !== null && data.bankAccounts.length === 0 && countryOptions.length > 0;
  return (
    <AccountSettingsPanel
      title={t.title}
      aria-label={t.title}
      action={data?.bankAccounts.length ? (
        <button
          type="button"
          className={primaryButton}
          disabled={busy || list.isFetching}
          onClick={() => run("management")}
        >
          {t.manage}
        </button>
      ) : canRegister ? (
        <button
          type="submit"
          form={onboardingFormId}
          className={primaryButton}
          disabled={busy || list.isFetching}
        >
          {t.register}
        </button>
      ) : null}
    >
      <div className="mt-5 space-y-4">
        {list.isPending ? (
          <p role="status">{t.loading}</p>
        ) : !data ? (
          <AccountStatusMessage variant="error">
            {t.failed}
          </AccountStatusMessage>
        ) : (
          <>
            {data.bankAccounts.length ? (
              <ul className="space-y-3">
                {data.bankAccounts.map((bank) => (
                  <li
                    key={bank.payoutAccountIdentifier}
                    className="flex items-center gap-3 rounded-lg border border-stroke-subtle p-3 sm:p-4"
                  >
                    <BankAccountLogo bankName={bank.bankName} />
                    <div className="min-w-0">
                      <p className="wrap-break-word font-semibold">
                        {bank.bankName ?? t.unknownBank}
                      </p>
                      <p className="mt-0.5 text-sm tabular-nums text-text-muted">
                        •••• {bank.last4 && /^\d{4}$/.test(bank.last4) ? bank.last4 : "—"}{" "}
                        {bank.currency?.toUpperCase() ?? "—"}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
            {!data.bankAccounts.length && !countryOptions.length ? (
              <AccountStatusMessage variant="warning">
                {t.countryOptionsUnavailable}
              </AccountStatusMessage>
            ) : null}
            {canRegister ? (
              <form
                id={onboardingFormId}
                className="space-y-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  run("onboarding");
                }}
              >
                <label className="block">
                  {t.country}
                  <select
                    aria-label={t.country}
                    aria-describedby={countryHintId}
                    required
                    disabled={busy}
                    value={countryCode}
                    onChange={(event) => setCountryCode(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-stroke-subtle bg-surface-base p-3"
                  >
                    <option value="">{t.chooseCountry}</option>
                    {countryOptions.map(({ code, label }) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <p id={countryHintId} className="text-sm text-text-muted">
                  {t.countryHint}
                </p>
                <p className="text-sm text-text-muted">{t.registrationDelay}</p>
              </form>
            ) : null}
          </>
        )}
        {message && (data || message !== "failed") ? (
          <AccountStatusMessage
            variant={message === "resume" ? "warning" : "error"}
          >
            {t[message]}
          </AccountStatusMessage>
        ) : null}
      </div>
    </AccountSettingsPanel>
  );
}
