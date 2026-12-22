import { loadStripe } from "@stripe/stripe-js/pure";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { MonetizationPrincipal } from "@/gateways/monetization/monetizationPrincipal";
import { PaymentCardsPanel } from "./PaymentCardsPanel";
import { paymentCardsDictionaries } from "@/i18n/paymentCards";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  prepare: vi.fn(),
  complete: vi.fn(),
  delete: vi.fn(),
  createPaymentMethod: vi.fn(),
  confirm: vi.fn(),
  refresh: vi.fn(),
  verified: null as null | (() => unknown),
}));
vi.mock("@/gateways/monetization/paymentCards", async (load) => ({
  ...(await load<typeof import("@/gateways/monetization/paymentCards")>()),
  paymentCardsApi: mocks,
}));
vi.mock("@stripe/stripe-js/pure", () => ({
  loadStripe: vi.fn().mockResolvedValue({}),
}));
vi.mock("@stripe/react-stripe-js", () => {
  function StripeInput({ onChange }: { onChange: (event: { complete: boolean }) => void }) {
    return <input onChange={(event) => onChange({ complete: event.currentTarget.value === "complete" })} />;
  }
  return {
    Elements: ({ children }: { children: React.ReactNode }) => children,
    CardNumberElement: StripeInput,
    CardExpiryElement: StripeInput,
    CardCvcElement: StripeInput,
    useStripe: () => ({ createPaymentMethod: mocks.createPaymentMethod, confirmCardSetup: mocks.confirm }),
    useElements: () => ({
      getElement: (element: string) => element === "cardNumber" ? { type: element } : null,
    }),
  };
});
vi.mock("@/components/User/ExternalConnectionVerification", () => ({
  ExternalConnectionVerification: ({
    onVerified,
  }: {
    onVerified: () => unknown;
  }) => (
    <button
      onClick={() => {
        mocks.verified = onVerified;
        void onVerified();
      }}
    >
      Verify
    </button>
  ),
}));
const id = "11111111-1111-4111-8111-111111111111";
const card = {
  paymentMethodIdentifier: id,
  type: "card" as const,
  brand: "visa",
  last4: "4242",
  expMonth: 12,
  expYear: 2030,
  isDefault: true,
  status: "active" as const,
  archivedAt: null,
};
const t = paymentCardsDictionaries.ja;
const principal: MonetizationPrincipal = {
  principalIdentifier: id,
  identityIdentifier: id,
  status: "active" as const,
  accountPrincipalCount: 1,
  policies: [
    {
      policyIdentifier: id,
      name: "Owner",
      statements: [
        {
          effect: "allow" as const,
          actions: [
            "payment_method_read",
            "card_registration_prepare",
            "payment_method_register",
            "payment_method_delete",
          ],
          resourceTypes: ["payment_method"],
          condition: null,
        },
      ],
    },
  ],
};
function panel(scope = "account-A", p = principal) {
  return (
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PaymentCardsPanel
        key={scope}
        scope={scope}
        accountIdentifier={id}
        principal={p}
        t={t}
        refreshAccess={mocks.refresh}
      />
    </QueryClientProvider>
  );
}
beforeEach(() => {
  sessionStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_fixture");
  mocks.list
    .mockReset()
    .mockResolvedValue({ ok: true, data: { paymentMethods: [] } });
  mocks.prepare
    .mockReset()
    .mockResolvedValue({
      ok: true,
      data: {
        setupIntentIdentifier: "seti_fixture",
        clientSecret: "seti_fixture_secret_PRIVATE",
      },
    });
  mocks.complete.mockReset().mockResolvedValue({ ok: true, data: card });
  mocks.delete.mockReset().mockResolvedValue({ ok: true });
  mocks.createPaymentMethod.mockReset().mockResolvedValue({
    paymentMethod: { id: "pm_fixture" },
  });
  mocks.confirm
    .mockReset()
    .mockResolvedValue({
      setupIntent: { id: "seti_fixture", status: "succeeded" },
    });
  mocks.refresh.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});
async function start() {
  const add = await screen.findByRole("button", { name: t.add });
  await waitFor(() => expect(add).toBeEnabled());
  fireEvent.click(add);
  const dialog = await screen.findByRole("dialog", { name: t.add });
  const submit = within(dialog).getByRole("button", { name: t.save });
  expect(submit).toBeDisabled();
  for (const name of [t.cardNumber, t.expiry, t.securityCode]) {
    expect(submit).toBeDisabled();
    const field = within(dialog).getByRole("group", { name });
    fireEvent.change(within(field).getByRole("textbox"), { target: { value: "complete" } });
  }
  expect(submit).toBeEnabled();
}
it("closes the add-card dialog without submitting and returns to the add button", async () => {
  render(panel());
  await start();
  const dialog = screen.getByRole("dialog", { name: t.add });
  expect(within(dialog).queryByRole("button", { name: t.cancel })).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: t.close }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByText(t.empty)).toBeVisible();
  await waitFor(() => expect(screen.getByRole("button", { name: t.add })).toHaveFocus());
  expect(mocks.createPaymentMethod).not.toHaveBeenCalled();
  expect(mocks.prepare).not.toHaveBeenCalled();
  expect(mocks.confirm).not.toHaveBeenCalled();
  expect(mocks.complete).not.toHaveBeenCalled();
});
it("shows only verification until the server allows the list to be read", async () => {
  const required = { ok: false, status: 401, code: "recent_authentication_required" };
  mocks.list.mockResolvedValueOnce(required).mockResolvedValueOnce(required)
    .mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  render(panel());
  const verify = await screen.findByRole("button", { name: "Verify" });
  expect(screen.queryByRole("button", { name: t.add })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.remove })).not.toBeInTheDocument();
  expect(screen.queryByText(t.empty)).not.toBeInTheDocument();

  fireEvent.click(verify);
  await waitFor(() => expect(mocks.list).toHaveBeenCalledTimes(2));
  expect(screen.queryByRole("button", { name: t.add })).not.toBeInTheDocument();
  fireEvent.click(verify);
  expect(await screen.findByRole("button", { name: t.add })).toBeEnabled();
  expect(screen.getByRole("button", { name: t.remove })).toBeVisible();
  expect(mocks.prepare).not.toHaveBeenCalled();
  expect(mocks.delete).not.toHaveBeenCalled();
});
it("shows empty state, confirms with Stripe and waits for authoritative backend completion", async () => {
  let complete!: (v: unknown) => void;
  mocks.complete.mockImplementation(
    () =>
      new Promise((r) => {
        complete = r;
      }),
  );
  const view = render(panel());
  await screen.findByText(t.empty);
  expect(screen.queryByRole("button", { name: "一覧を更新" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.retry })).not.toBeInTheDocument();
  await start();
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await waitFor(() =>
    expect(mocks.complete).toHaveBeenCalledWith("seti_fixture"),
  );
  expect(mocks.createPaymentMethod).toHaveBeenCalledWith({
    type: "card",
    card: { type: "cardNumber" },
  });
  expect(mocks.prepare).toHaveBeenCalledWith("pm_fixture");
  expect(mocks.confirm).toHaveBeenCalledWith("seti_fixture_secret_PRIVATE");
  expect(screen.queryByRole("button", { name: t.retryCompletion })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.cancel })).not.toBeInTheDocument();
  expect(screen.queryByText(t.saved)).not.toBeInTheDocument();
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  await act(async () => complete({ ok: true, data: card }));
  const notice = await screen.findByRole("status");
  expect(notice).toHaveTextContent(t.saved);
  expect(notice).toHaveClass("border-status-success");
  expect(screen.getByText(/4242/)).toBeInTheDocument();
  expect(JSON.stringify(mocks.complete.mock.calls)).not.toContain("secret");
  expect(sessionStorage.length).toBe(0);
  view.unmount();
});
it("shows a duplicate without confirming a SetupIntent or completing registration", async () => {
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  mocks.prepare.mockResolvedValue({ ok: false, status: 409, code: "payment_method_already_exists" });
  render(panel());
  await start();
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  expect(await screen.findByText(t.alreadyRegistered)).toBeVisible();
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(mocks.prepare).toHaveBeenCalledWith("pm_fixture");
  expect(mocks.confirm).not.toHaveBeenCalled();
  expect(mocks.complete).not.toHaveBeenCalled();
});
it("returns to the add button when preparation fails", async () => {
  let finish!: (result: unknown) => void;
  mocks.prepare.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  render(panel());
  await start();
  const add = screen.getByRole("button", { name: t.add });
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await waitFor(() => expect(mocks.prepare).toHaveBeenCalledTimes(1));
  expect(add).toBeDisabled();
  expect(screen.queryByRole("button", { name: t.resume })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.cancel })).not.toBeInTheDocument();

  await act(async () => finish({ ok: false, status: 503 }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.failed);
  expect(add).toBeEnabled();
  expect(screen.queryByRole("button", { name: t.resume })).not.toBeInTheDocument();
  await start();
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await waitFor(() => expect(mocks.prepare).toHaveBeenCalledTimes(2));
});
it("deletes only the confirmed card then the final card to reach zero", async () => {
  const second = {
    ...card,
    paymentMethodIdentifier: "22222222-2222-4222-8222-222222222222",
    brand: "mastercard",
    last4: "4444",
    isDefault: false,
  };
  mocks.list.mockResolvedValue({
    ok: true,
    data: { paymentMethods: [card, second] },
  });
  render(panel());
  await screen.findByText(/4444/);
  expect(screen.getByText(t.defaultCard).closest("li")).toHaveTextContent("4242");
  expect(screen.getByRole("img", { name: "Visa" })).toHaveAttribute("src", "/payment-brands/visa.svg");
  expect(screen.getByRole("img", { name: "Mastercard" })).toHaveAttribute("src", "/payment-brands/mastercard.svg");
  fireEvent.click(screen.getAllByRole("button", { name: t.remove })[0]);
  const dialog = screen.getByRole("dialog", { name: t.deleteTitle });
  expect(within(dialog).getByRole("img", { name: "Visa" })).toBeVisible();
  expect(within(dialog).getByText(/4242/)).toBeVisible();
  expect(within(dialog).queryByText(/最後の1枚/)).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole("button", { name: t.cancel }));
  expect(screen.queryByRole("dialog", { name: t.deleteTitle })).not.toBeInTheDocument();
  expect(mocks.delete).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole("button", { name: t.remove })[0]);
  mocks.list.mockResolvedValue({
    ok: true,
    data: { paymentMethods: [{ ...second, isDefault: true }] },
  });
  fireEvent.click(
    within(screen.getByRole("dialog", { name: t.deleteTitle })).getByRole("button", {
      name: t.remove,
    }),
  );
  await waitFor(() =>
    expect(screen.queryByText(/4242/)).not.toBeInTheDocument(),
  );
  expect(screen.getByText(t.defaultCard).closest("li")).toHaveTextContent("4444");
  expect(mocks.delete).toHaveBeenCalledWith(id);
  fireEvent.click(screen.getByRole("button", { name: t.remove }));
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [] } });
  fireEvent.click(
    within(screen.getByRole("dialog", { name: t.deleteTitle })).getByRole("button", {
      name: t.remove,
    }),
  );
  expect(await screen.findByText(t.empty)).toBeInTheDocument();
  expect(await screen.findByRole("status")).toHaveTextContent(t.deleted);
  expect(mocks.delete).toHaveBeenLastCalledWith(second.paymentMethodIdentifier);
});
it("still shows the masked number when there is no matching brand artwork", async () => {
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [{ ...card, brand: "eftpos_au" }] } });
  render(panel());
  expect(await screen.findByText(/eftpos_au.*4242/)).toBeVisible();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
it.each(["authentication_failure", "authentication_canceled"])(
  "does not register Stripe %s; keeps the same SetupIntent for retry",
  async (code) => {
    mocks.confirm.mockResolvedValueOnce({
      error: { code, message: "unsafe provider details" },
    });
    render(panel());
    await start();
    fireEvent.click(screen.getByRole("button", { name: t.save }));
    await screen.findByText(t.stripeFailed);
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(
      screen.queryByText("unsafe provider details"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t.save }));
    await screen.findByText(t.saved);
    expect(mocks.prepare).toHaveBeenCalledTimes(1);
  },
);
it("retries failed completion without confirming Stripe or creating another intent", async () => {
  mocks.complete
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValue({ ok: true, data: card });
  render(panel());
  await start();
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await screen.findByText(t.completionFailed);
  fireEvent.click(screen.getByRole("button", { name: t.retryCompletion }));
  await screen.findByText(t.saved);
  expect(mocks.confirm).toHaveBeenCalledTimes(1);
  expect(mocks.prepare).toHaveBeenCalledTimes(1);
  expect(mocks.complete).toHaveBeenCalledTimes(2);
});
it("re-authenticates a pending delete and resumes the same operation", async () => {
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  mocks.delete
    .mockResolvedValueOnce({
      ok: false,
      status: 401,
      code: "recent_authentication_required",
    })
    .mockResolvedValue({ ok: true });
  render(panel());
  await screen.findByText(/4242/);
  fireEvent.click(screen.getByRole("button", { name: t.remove }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: t.remove,
    }),
  );
  await screen.findByText("Verify");
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [] } });
  fireEvent.click(screen.getByText("Verify"));
  await screen.findByText(t.empty);
  expect(mocks.delete).toHaveBeenCalledTimes(2);
});
it("does not use group management as card authority", async () => {
  const p = { ...principal, policies: [] };
  render(panel("account-A", p));
  expect(screen.queryByRole("button", { name: t.add })).not.toBeInTheDocument();
  expect(mocks.list).not.toHaveBeenCalled();
});
it("clears private state when the list refresh after deletion is forbidden", async () => {
  mocks.list
    .mockResolvedValueOnce({ ok: true, data: { paymentMethods: [card] } })
    .mockResolvedValue({ ok: false, status: 403 });
  render(panel());
  await screen.findByText(/4242/);
  fireEvent.click(screen.getByRole("button", { name: t.remove }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: t.remove,
    }),
  );
  await screen.findByText(t.forbidden);
  expect(screen.queryByText(/4242/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: t.add })).not.toBeInTheDocument();
  expect(mocks.refresh).toHaveBeenCalled();
});
it("ignores late Stripe success after switching accounts", async () => {
  let finish!: (v: unknown) => void;
  mocks.confirm.mockImplementation(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  const view = render(panel());
  await start();
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await waitFor(() => expect(mocks.confirm).toHaveBeenCalledTimes(1));
  view.rerender(panel("account-B"));
  await act(async () =>
    finish({ setupIntent: { id: "seti_fixture", status: "succeeded" } }),
  );
  expect(mocks.complete).not.toHaveBeenCalled();
  expect(screen.queryByText(t.saved)).not.toBeInTheDocument();
});
it("distinguishes committed save from failed list refresh and never replays the write", async () => {
  mocks.list
    .mockResolvedValueOnce({ ok: true, data: { paymentMethods: [] } })
    .mockResolvedValueOnce({ ok: false, status: 503 })
    .mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  render(panel());
  await start();
  fireEvent.click(screen.getByRole("button", { name: t.save }));
  await screen.findByText(t.savedRefreshFailed);
  fireEvent.click(screen.getByRole("button", { name: t.retry }));
  await screen.findByText(/4242/);
  expect(mocks.complete).toHaveBeenCalledTimes(1);
});
it("does not create an intent when the public Stripe key is not configured", async () => {
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "");
  render(panel());
  await screen.findByText(t.empty);
  fireEvent.click(screen.getByRole("button", { name: t.add }));
  expect(await screen.findByRole("alert")).toHaveTextContent(t.unconfigured);
  expect(mocks.prepare).not.toHaveBeenCalled();
});
it("shows the verification action only when a pending deletion requires it", async () => {
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  mocks.delete.mockResolvedValue({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
  render(panel());
  await screen.findByText(/4242/);
  fireEvent.click(screen.getByRole("button", { name: t.remove }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: t.remove,
    }),
  );
  await screen.findByText("Verify");
  expect(screen.queryByRole("button", { name: t.cancel })).not.toBeInTheDocument();
  expect(screen.queryByText(/4242/)).not.toBeInTheDocument();
  expect(mocks.delete).toHaveBeenCalledTimes(1);
});
it("reports Stripe SDK load failures without completing registration", async () => {
  vi.mocked(loadStripe).mockRejectedValueOnce(new Error("unreachable"));
  render(panel());
  const add = await screen.findByRole("button", { name: t.add });
  await waitFor(() => expect(add).toBeEnabled());
  fireEvent.click(add);
  await screen.findByText(t.stripeFailed);
  expect(mocks.complete).not.toHaveBeenCalled();
});
it("preserves an in-flight operation across a locale change", async () => {
  let finish!: (v: unknown) => void;
  mocks.delete.mockImplementation(
    () =>
      new Promise((r) => {
        finish = r;
      }),
  );
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [card] } });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const element = (labels: typeof t) => (
    <QueryClientProvider client={client}>
      <PaymentCardsPanel
        scope="scope-A"
        accountIdentifier={id}
        principal={principal}
        t={labels}
        refreshAccess={mocks.refresh}
      />
    </QueryClientProvider>
  );
  const view = render(element(t));
  await screen.findByText(/4242/);
  fireEvent.click(screen.getByRole("button", { name: t.remove }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: t.remove,
    }),
  );
  await waitFor(() => expect(mocks.delete).toHaveBeenCalledTimes(1));
  view.rerender(element(paymentCardsDictionaries.en));
  expect(screen.queryByRole("button", { name: paymentCardsDictionaries.en.resume })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: paymentCardsDictionaries.en.cancel })).not.toBeInTheDocument();
  mocks.list.mockResolvedValue({ ok: true, data: { paymentMethods: [] } });
  await act(async () => finish({ ok: true }));
  await screen.findByText(paymentCardsDictionaries.en.deleted);
  expect(
    screen.getByRole("button", { name: paymentCardsDictionaries.en.add }),
  ).toBeEnabled();
});
