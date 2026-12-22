import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { useAuthStore } from "@/gateways/auth/authStore";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import { AdvertisementClient } from "./AdvertisementClient";
const id = "11111111-1111-4111-8111-111111111111";
const api = vi.hoisted(() => ({ principal: vi.fn(), activate: vi.fn(), refresh: vi.fn(), identity: null as unknown as AuthenticatedIdentitySummary }));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, refreshIdentity: api.refresh, t: dictionaries.ja.admin }) }));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal, activateAdvertisement: api.activate }));
const snapshot = { status: "available", principal: { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [] } };
const text = () => dictionaries.ja.admin.advertisement;
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>);
}
beforeEach(() => {
  api.identity = { identityIdentifier: id, identityName: "Actor", email: "a@example.test", language: "ja", accountIdentifier: id, accountType: "corporation", accountPrincipalIdentifier: id, account: { status: "active" }, accountPrincipalStatus: "active", accountPolicies: [], siteManagementPolicies: [], siteManagementPrincipalStatus: "active" };
  useAuthStore.setState({ identity: api.identity, status: "authenticated", sessionVersion: 1 });
  api.principal.mockReset().mockResolvedValue({ status: "missing" }); api.activate.mockReset().mockResolvedValue({ ok: true });
  api.refresh.mockReset().mockImplementation(async () => { useAuthStore.setState({ status: "loading" }); await Promise.resolve(); useAuthStore.setState({ status: "authenticated", identity: api.identity }); return api.identity; });
});
afterEach(cleanup);
describe("Advertisement activation", () => {
  it("shows images for an image-read policy without group-management permission", async () => {
    api.principal.mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions: ["image_read", "image_upload"], resourceTypes: ["image"], condition: null }] }] } });
    renderPage();
    expect(await screen.findByRole("tab", { name: "画像アップロード" })).toHaveAttribute("href", "/admin/advertisement/images");
  });
  it.each([201, 409])("activates explicitly, prevents duplicate requests, and refetches on %s", async status => {
    let finish!: (value: unknown) => void;
    api.activate.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    api.principal.mockResolvedValueOnce({ status: "missing" }).mockResolvedValue(snapshot);
    renderPage(); const button = await screen.findByRole("button", { name: text().activate });
    expect(api.activate).not.toHaveBeenCalled(); fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(api.activate).toHaveBeenCalledTimes(1)); expect(screen.getByRole("button", { name: text().activating })).toBeDisabled();
    await act(async () => finish(status === 201 ? { ok: true } : { ok: false, status }));
    expect(await screen.findByText(text().active)).toBeInTheDocument(); expect(api.principal).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("button", { name: text().activate })).not.toBeInTheDocument();
  });
  it.each(["suspended", "forced_stop"])("does not reactivate stopped %s", async status => {
    api.principal.mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, status } }); renderPage();
    expect(await screen.findByText(text().stopped)).toBeInTheDocument(); expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
  it.each([403, 500])("distinguishes read failure %s from missing enrollment", async httpStatus => {
    api.principal.mockResolvedValue({ status: "error", httpStatus }); renderPage();
    expect(await screen.findByText(httpStatus === 403 ? text().forbidden : text().error)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: text().activate })).not.toBeInTheDocument();
  });
  it.each([403, 500])("distinguishes activation denial/error %s", async status => {
    api.activate.mockResolvedValue({ ok: false, status }); renderPage(); fireEvent.click(await screen.findByRole("button", { name: text().activate }));
    expect(await screen.findByText(status === 403 ? text().forbidden : text().activationFailed)).toBeInTheDocument();
    expect(screen.queryByText(text().active)).not.toBeInTheDocument();
  });
  it.each([{ accountType: "individual" }, { account: { status: "suspended" } }, { accountPrincipalStatus: "forced_stop" as const }])("blocks ineligible direct loads %j", change => {
    api.identity = { ...api.identity, ...change }; useAuthStore.setState({ identity: api.identity }); renderPage();
    expect(screen.queryByRole("button")).not.toBeInTheDocument(); expect(api.principal).not.toHaveBeenCalled(); expect(api.activate).not.toHaveBeenCalled();
  });
  it("initializes browser identity on a fresh direct load", async () => {
    useAuthStore.setState({ identity: null, status: "loading", sessionVersion: 0 }); renderPage();
    await screen.findByRole("button", { name: text().activate }); expect(api.refresh).toHaveBeenCalled();
  });
  it.each(["account", "actor", "delegation", "session"])("ignores late activation after %s change", async field => {
    let finish!: (value: unknown) => void; api.activate.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    renderPage(); fireEvent.click(await screen.findByRole("button", { name: text().activate }));
    await waitFor(() => expect(api.activate).toHaveBeenCalledTimes(1));
    api.identity = { ...api.identity, ...(field === "account" ? { accountIdentifier: "other" } : field === "actor" ? { identityIdentifier: "other" } : field === "delegation" ? { delegationIdentifier: "other" } : {}) };
    act(() => useAuthStore.setState({ identity: api.identity, sessionVersion: field === "session" ? 2 : 1 }));
    await waitFor(() => expect(screen.getByRole("button", { name: text().activate })).toBeEnabled());
    const reads = api.principal.mock.calls.length; await act(async () => finish({ ok: true }));
    expect(api.principal).toHaveBeenCalledTimes(reads); expect(screen.queryByText(text().active)).not.toBeInTheDocument();
  });
  it("ignores a late private read from account A", async () => {
    let finish!: (value: unknown) => void; api.principal.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue({ status: "missing" });
    renderPage(); await waitFor(() => expect(api.principal).toHaveBeenCalledTimes(1));
    api.identity = { ...api.identity, accountIdentifier: "other" }; act(() => useAuthStore.setState({ identity: api.identity }));
    await screen.findByRole("button", { name: text().activate }); await act(async () => finish(snapshot));
    expect(screen.queryByText(text().active)).not.toBeInTheDocument();
  });
});
