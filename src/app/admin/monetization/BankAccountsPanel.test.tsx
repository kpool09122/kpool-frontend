import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BankAccountsPanel } from "./BankAccountsPanel";
import { bankAccountsDictionaries } from "@/i18n/bankAccounts";
import type { MonetizationPrincipal } from "@/gateways/monetization/monetizationPrincipal";
const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  onboarding: vi.fn(),
  management: vi.fn(),
  refresh: vi.fn(),
  navigate: vi.fn(),
}));
vi.mock("@/gateways/monetization/bankAccounts", async (load) => ({
  ...(await load<typeof import("@/gateways/monetization/bankAccounts")>()),
  bankAccountsApi: mocks,
}));
vi.mock("@/components/User/ExternalConnectionVerification", () => ({
  ExternalConnectionVerification: ({
    onVerified,
    beforeRedirect,
    returnTo,
  }: {
    onVerified: () => unknown;
    beforeRedirect: () => unknown;
    returnTo: string;
  }) => (
    <>
      <span>{returnTo}</span>
      <button onClick={() => void onVerified()}>Verify</button>
      <button onClick={() => beforeRedirect()}>Social</button>
    </>
  ),
}));
const id = "11111111-1111-4111-8111-111111111111";
const principal: MonetizationPrincipal = {
  principalIdentifier: id,
  identityIdentifier: id,
  status: "active",
  accountPrincipalCount: 1,
  policies: [
    {
      policyIdentifier: id,
      name: "Owner",
      statements: [
        {
          effect: "allow",
          actions: ["bank_account_manage"],
          resourceTypes: ["bank_account"],
          condition: null,
        },
      ],
    },
  ],
};
const bank = {
  payoutAccountIdentifier: id,
  bankName: "Example Bank",
  last4: "1234",
  currency: "USD",
  isDefault: true,
};
const t = bankAccountsDictionaries.ja;
function panel(scope = "A", p = principal) {
  return (
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <BankAccountsPanel
        key={scope}
        scope={scope}
        accountIdentifier={id}
        principal={p}
        t={t}
        locale="ja"
        refreshAccess={mocks.refresh}
        navigate={mocks.navigate}
      />
    </QueryClientProvider>
  );
}
beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  mocks.list.mockReset().mockResolvedValue({
    ok: true,
    data: { bankAccounts: [], canReceivePayout: false, onboardingCountryCodes: ["CA", "JP"] },
  });
  mocks.onboarding.mockReset().mockResolvedValue({
    ok: true,
    data: { onboardingUrl: "https://connect.stripe.com/setup/fixture" },
  });
  mocks.management.mockReset().mockResolvedValue({
    ok: true,
    data: { managementUrl: "https://connect.stripe.com/express/fixture" },
  });
});
afterEach(cleanup);
async function register() {
  fireEvent.change(await screen.findByLabelText(t.country), {
    target: { value: "CA" },
  });
  fireEvent.click(screen.getByRole("button", { name: t.register }));
}
it("requests onboarding and resumes after the shared verification without treating redirect as saved", async () => {
  mocks.onboarding.mockResolvedValueOnce({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
  render(panel());
  await register();
  await screen.findByText("bank-accounts");
  fireEvent.click(screen.getByText("Verify"));
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith(
      "https://connect.stripe.com/setup/fixture",
    ),
  );
  expect(mocks.onboarding).toHaveBeenLastCalledWith({
    countryCode: "CA",
  });
  expect(screen.queryByText("Example Bank")).not.toBeInTheDocument();
});
it("offers only the onboarding countries returned by the API", async () => {
  render(panel());
  const select = await screen.findByRole("combobox", { name: t.country });
  expect(select).toHaveAccessibleDescription(t.countryHint);
  expect(screen.getByRole("option", { name: /カナダ/ })).toHaveValue("CA");
  expect(screen.getByRole("option", { name: /日本/ })).toHaveValue("JP");
  expect(screen.getAllByRole("option")).toHaveLength(3);
});

it("keeps onboarding unavailable when the country list is missing", async () => {
  mocks.list.mockResolvedValue({
    ok: true,
    data: { bankAccounts: [], canReceivePayout: false },
  });
  render(panel());
  await screen.findByText(t.countryOptionsUnavailable);
  expect(screen.queryByRole("button", { name: t.register })).not.toBeInTheDocument();
});

it("matches bank logos by name and falls back for unknown banks or failed images", async () => {
  const bankNames = ["三菱ＵＦＪ銀行", "JPMORGAN CHASE BANK, N.A.", "신한은행", "STRIPE TEST BANK"];
  mocks.list.mockResolvedValue({
    ok: true,
    data: {
      bankAccounts: bankNames.map((bankName) => ({
        ...bank,
        bankName,
        payoutAccountIdentifier: bankName,
      })),
      canReceivePayout: true,
    },
  });
  render(panel());

  const [mufg, chase, shinhan, unknown] = await screen.findAllByRole("listitem");
  expect(mufg.querySelector("img")).toHaveAttribute("src", "/bank-logos/mufg.svg");
  expect(chase.querySelector("img")).toHaveAttribute("src", "/bank-logos/chase.svg");
  expect(shinhan.querySelector("img")).toHaveAttribute("src", "/bank-logos/shinhan.svg");
  expect(unknown.querySelector("img")).toBeNull();
  expect(unknown.querySelector("svg")).toBeInTheDocument();

  fireEvent.error(chase.querySelector("img")!);
  expect(chase.querySelector("img")).toBeNull();
  expect(chase.querySelector("svg")).toBeInTheDocument();
});

it("displays the masked bank account, resumes management, and reflects changes on return", async () => {
  mocks.list.mockResolvedValue({
    ok: true,
    data: { bankAccounts: [bank], canReceivePayout: false },
  });
  mocks.management.mockResolvedValueOnce({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
  const initial = render(panel());
  await screen.findByText(/Example Bank/);
  expect(screen.getByText(/•••• 1234 USD/)).toBeInTheDocument();
  fireEvent.click(screen.getByText(t.manage));
  await screen.findByText("Verify");
  fireEvent.click(screen.getByText("Verify"));
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith(
      "https://connect.stripe.com/express/fixture",
    ),
  );
  mocks.list.mockResolvedValue({
    ok: true,
    data: {
      bankAccounts: [{ ...bank, last4: "5678", currency: "krw" }],
      canReceivePayout: true,
    },
  });
  initial.unmount();
  const afterChange = render(panel());
  await screen.findByText(/•••• 5678 KRW/);
  expect(screen.queryByText(/1234/)).not.toBeInTheDocument();
  mocks.list.mockResolvedValue({
    ok: true,
    data: { bankAccounts: [], canReceivePayout: false },
  });
  afterChange.unmount();
  render(panel());
  await screen.findByText(t.countryOptionsUnavailable);
  expect(screen.queryByText(t.manage)).not.toBeInTheDocument();
});
it("requires verification for reads, refetches after it, and never infers completion from the return URL", async () => {
  mocks.list.mockResolvedValueOnce({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
  render(panel());
  await screen.findByText("Verify");
  fireEvent.click(screen.getByText("Verify"));
  await screen.findByRole("button", { name: t.register });
  expect(mocks.onboarding).not.toHaveBeenCalled();
});
it("shows a read failure after verification and loads the latest status on revisit", async () => {
  mocks.list
    .mockResolvedValueOnce({
      ok: true,
      data: { bankAccounts: [bank], canReceivePayout: false },
    })
    .mockResolvedValue({ ok: false, status: 500 });
  mocks.management.mockResolvedValueOnce({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
  const initial = render(panel());
  fireEvent.click(await screen.findByText(t.manage));
  fireEvent.click(await screen.findByText("Verify"));
  await waitFor(() =>
    expect(screen.queryByText("Verify")).not.toBeInTheDocument(),
  );
  expect(screen.getByText(t.failed)).toBeInTheDocument();
  mocks.list.mockResolvedValue({
    ok: true,
    data: { bankAccounts: [], canReceivePayout: false },
  });
  initial.unmount();
  render(panel());
  await screen.findByText(t.countryOptionsUnavailable);
});
it("does not load or offer actions without a grant", async () => {
  render(panel("A", { ...principal, policies: [] }));
  await act(async () => {});
  expect(mocks.list).not.toHaveBeenCalled();
  expect(screen.queryByText(t.register)).not.toBeInTheDocument();
});
it("hides cached banks and refreshes access after forbidden issuance", async () => {
  mocks.list.mockResolvedValue({
    ok: true,
    data: { bankAccounts: [bank], canReceivePayout: true },
  });
  mocks.management.mockResolvedValue({ ok: false, status: 403 });
  render(panel());
  await screen.findByText(/Example Bank/);
  fireEvent.click(screen.getByText(t.manage));
  await screen.findByText(t.forbidden);
  expect(screen.queryByText(/1234/)).not.toBeInTheDocument();
  expect(mocks.refresh).toHaveBeenCalled();
});
it("discards late links after account scope change", async () => {
  let resolve!: (value: unknown) => void;
  mocks.onboarding.mockImplementation(
    () =>
      new Promise((r) => {
        resolve = r;
      }),
  );
  const view = render(panel());
  await register();
  await waitFor(() => expect(mocks.onboarding).toHaveBeenCalledTimes(1));
  view.rerender(panel("B"));
  await act(async () =>
    resolve({
      ok: true,
      data: { onboardingUrl: "https://connect.stripe.com/setup/old" },
    }),
  );
  expect(mocks.navigate).not.toHaveBeenCalled();
});
it("restores only an explicit management intent after social verification", async () => {
  mocks.list.mockResolvedValue({
    ok: true,
    data: { bankAccounts: [bank], canReceivePayout: true },
  });
  mocks.management.mockResolvedValueOnce({
    ok: false,
    status: 401,
    code: "recent_authentication_required",
  });
  const view = render(panel());
  await screen.findByText(t.manage);
  fireEvent.click(screen.getByText(t.manage));
  await screen.findByText("Social");
  fireEvent.click(screen.getByText("Social"));
  view.unmount();
  render(panel());
  await screen.findByText(t.resume);
  expect(mocks.management).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText(t.manage));
  await waitFor(() => expect(mocks.management).toHaveBeenCalledTimes(2));
});
