import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { useAuthStore } from "@/gateways/auth/authStore";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import { AdvertisementClient } from "./AdvertisementClient";
const id = "11111111-1111-4111-8111-111111111111";
const other = "22222222-2222-4222-8222-222222222222";
const paths = { root: "/admin/advertisement", images: "/admin/advertisement/images", groups: "/admin/advertisement/principal-groups" };
const api = vi.hoisted(() => ({ pathname: "", principal: vi.fn(), activate: vi.fn(), groups: vi.fn(), save: vi.fn(), refresh: vi.fn(), identity: null as unknown as AuthenticatedIdentitySummary }));
vi.mock("next/navigation", async load => ({
 ...await load<typeof import("next/navigation")>(),
 usePathname: () => api.pathname,
 useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, refreshIdentity: api.refresh, t: dictionaries.ja.admin }) }));
vi.mock("@/gateways/advertisement/advertisementImages", () => ({
 fetchAdvertisementImages: async () => ({ images: [], nextCursor: null }),
}));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal, activateAdvertisement: api.activate, fetchAdvertisementGroups: api.groups, saveAdvertisementGroups: api.save }));
const snapshot = { status: "available" as const, principal: { principalIdentifier: id, identityIdentifier: id, status: "active" as const, accountPrincipalCount: 2, policies: [{ policyIdentifier: id, name: "Owner", statements: [{ effect: "allow" as const, actions: ["principal_group_manage" as const], resourceTypes: ["principal_group" as const], condition: null }] }] } };
const users = [id, other].map((principalIdentifier, index) => ({ principalIdentifier, identityIdentifier: principalIdentifier, identityName: index ? "Successor" : "Original", email: `${index}@example.test`, status: "active" as const }));
const list = { groups: [{ principalGroupIdentifier: id, accountIdentifier: id, name: "Owners", description: "Administrators", roleIdentifiers: [other], isDefault: false, members: [users[0]] }], users };
function renderPage() {
 const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
 const page = () => <QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>;
 const view = render(page());
 return view;
}
function editSuccessorGroups() {
 const row = screen.getByRole("heading", { name: "Successor" }).closest("article")!;
 fireEvent.click(within(row).getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupEditUserGroups }));
 fireEvent.click(within(screen.getByRole("dialog")).getByRole("checkbox", { name: "Owners" }));
 fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupDialogConfirm }));
}
beforeEach(() => {
 api.pathname = paths.groups;
 api.identity = { identityIdentifier: id, identityName: "Actor", email: "actor@example.test", language: "ja", accountType: "corporation", accountIdentifier: id, accountPrincipalIdentifier: id, account: { status: "active" }, accountPrincipalStatus: "active", accountPolicies: [], siteManagementPolicies: [], siteManagementPrincipalStatus: "active" };
 useAuthStore.setState({ identity: api.identity, status: "authenticated", sessionVersion: 1 });
 api.principal.mockReset().mockResolvedValue(snapshot); api.activate.mockReset().mockResolvedValue({ ok: true }); api.groups.mockReset().mockResolvedValue(list); api.save.mockReset().mockResolvedValue({ committed: true, refresh: { ok: true, data: list } });
 api.refresh.mockReset().mockImplementation(async () => { useAuthStore.setState({ status: "loading" }); await Promise.resolve(); useAuthStore.setState({ status: "authenticated", identity: api.identity }); return api.identity; });
});
afterEach(cleanup);
describe("Advertisement settings", () => {
 it.each([
  [paths.root, paths.images],
  [paths.images, paths.images],
  [paths.groups, paths.groups],
 ])("orders images before permissions and selects the correct panel at %s", async (pathname, selected) => {
  api.pathname = pathname;
  const imagePolicy = { policyIdentifier: other, name: "Administrator", statements: [
   { effect: "allow", actions: ["image_read", "image_upload"], resourceTypes: ["image"], condition: null },
  ] };
  api.principal.mockResolvedValue({
   ...snapshot,
   principal: { ...snapshot.principal, policies: [...snapshot.principal.policies, imagePolicy] },
  });
  renderPage();
  const tabs = await screen.findAllByRole("tab");
  expect(tabs.map(tab => tab.textContent)).toEqual([
   dictionaries.ja.admin.advertisement.images.tab, dictionaries.ja.admin.wikiPrincipalGroupManagementTab,
  ]);
  expect(screen.getByRole("tab", { selected: true })).toHaveAttribute("href", selected);
  if (selected === paths.images) {
   expect(await screen.findByText(dictionaries.ja.admin.advertisement.images.empty)).toBeVisible();
   expect(api.groups).not.toHaveBeenCalled();
  } else {
   expect(await screen.findByText("Successor")).toBeVisible();
  }
 });
 it.each([paths.root, paths.groups])("opens with the user permissions tab selected at %s", async pathname => {
  api.pathname = pathname;
  renderPage();
  const tab = await screen.findByRole("tab", { name: dictionaries.ja.admin.wikiPrincipalGroupManagementTab, selected: true });
  expect(tab).toHaveAttribute("href", paths.groups);
  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(await screen.findByText("Successor")).toBeInTheDocument();
  expect(screen.queryByText(dictionaries.ja.admin.advertisement.active)).not.toBeInTheDocument();
 });
 it.each([undefined, 1])("hides permission management on a direct visit with a count of %s", async accountPrincipalCount => {
  api.principal.mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, accountPrincipalCount } });
  renderPage();
  expect(await screen.findByText(dictionaries.ja.admin.advertisement.active)).toBeInTheDocument();
  expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  expect(screen.queryByText(dictionaries.ja.admin.advertisement.noPermission)).not.toBeInTheDocument();
  expect(api.groups).not.toHaveBeenCalled();
 });
 it("displays forced stops with a disabled lifecycle switch and can resume suspended members", async () => {
  const stopped = { ...list, users: [{ ...users[0], status: "forced_stop" }, { ...users[1], status: "suspended" }] };
  api.groups.mockResolvedValue(stopped); renderPage(); await screen.findByText("Successor");
  const original = within(screen.getByRole("heading", { name: "Original" }).closest("article")!);
  expect(original.getByText(dictionaries.ja.admin.principalStatus.forced_stop)).toBeInTheDocument();
  expect(original.getByRole("switch")).toBeDisabled();
  fireEvent.click(within(screen.getByRole("heading", { name: "Successor" }).closest("article")!).getByRole("switch"));
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  await waitFor(() => expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ principalStatuses: expect.arrayContaining([{ principalIdentifier: other, status: "active" }]) }), expect.any(String)));
 });
 it.each(["last_active_manager", "principal_status_change_forbidden"])("localizes conflict %s", async code => {
  api.save.mockRejectedValue(Object.assign(new Error("Conflict"), { status: 409, code }));
  renderPage(); await screen.findByText("Successor"); editSuccessorGroups();
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  expect(await screen.findByText(code === "last_active_manager" ? dictionaries.ja.admin.principalStatus.lastManager : dictionaries.ja.admin.principalStatus.forbiddenChange)).toBeInTheDocument();
 });
 it("shows a retryable list error", async () => {
  api.groups.mockRejectedValueOnce(new Error(dictionaries.ja.admin.advertisement.loadFailed)).mockResolvedValue(list);
  renderPage(); expect(await screen.findByText(dictionaries.ja.admin.advertisement.loadFailed)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupRetry }));
  expect(await screen.findByText("Successor")).toBeInTheDocument();
 });
 it.each(["actor", "delegation", "session"])("discards drafts and late save results after %s changes", async field => {
  let finish!: (value: unknown) => void; api.save.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  renderPage(); await screen.findByText("Successor"); editSuccessorGroups();
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  api.identity = { ...api.identity, ...(field === "actor" ? { identityIdentifier: other } : field === "delegation" ? { delegationIdentifier: other } : {}) };
  api.principal.mockResolvedValue({ status: "missing" });
  act(() => useAuthStore.setState({ identity: api.identity, sessionVersion: field === "session" ? 2 : 1 }));
  await screen.findByRole("button", { name: dictionaries.ja.admin.advertisement.activate });
  await act(async () => finish({ committed: true, refresh: { ok: true, data: list } }));
  expect(screen.queryByText("Successor")).not.toBeInTheDocument();
  expect(screen.queryByText(dictionaries.ja.admin.advertisement.saved)).not.toBeInTheDocument();
 });
 it("only enrolls explicitly and disables duplicate activation while awaiting authoritative access", async () => {
  api.principal.mockResolvedValueOnce({ status: "missing" }).mockResolvedValue(snapshot);
  let finish!: (value: { ok: true }) => void;
  api.activate.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  renderPage(); const button = await screen.findByRole("button", { name: "利用を開始する" });
  expect(api.activate).not.toHaveBeenCalled(); fireEvent.click(button); fireEvent.click(button);
  await waitFor(() => expect(api.activate).toHaveBeenCalledTimes(1)); expect(screen.getByRole("button", { name: "利用開始中…" })).toBeDisabled();
  await act(async () => finish({ ok: true }));
  expect(await screen.findByText("Successor")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: dictionaries.ja.admin.advertisement.title })).not.toBeInTheDocument();
  expect(screen.queryByText(dictionaries.ja.admin.advertisement.description)).not.toBeInTheDocument();
  expect(screen.queryByText("利用中です。")).not.toBeInTheDocument();
  expect(api.principal).toHaveBeenCalledTimes(2);
 });
 it.each(["suspended", "forced_stop"])("shows stopped %s without activation or management", async status => {
  api.principal.mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, status } }); renderPage();
  expect(await screen.findByText(dictionaries.ja.admin.advertisement.stopped)).toBeInTheDocument(); expect(screen.queryByRole("button", { name: "利用を開始する" })).not.toBeInTheDocument(); expect(api.groups).not.toHaveBeenCalled();
 });
 it("shows a retryable error and does not mistake errors for missing enrollment", async () => {
  api.principal.mockResolvedValueOnce({ status: "error" }).mockResolvedValue(snapshot); renderPage();
  expect(await screen.findByText(dictionaries.ja.admin.advertisement.error)).toBeInTheDocument(); fireEvent.click(screen.getByRole("button", { name: "再取得" })); expect(await screen.findByText("Successor")).toBeInTheDocument();
 });
 it.each([403, 500])("reports activation failure %s", async status => {
  api.principal.mockResolvedValue({ status: "missing" }); api.activate.mockResolvedValue({ ok: false, status }); renderPage(); fireEvent.click(await screen.findByRole("button", { name: "利用を開始する" })); expect(await screen.findByText(status === 403 ? dictionaries.ja.admin.advertisement.forbidden : dictionaries.ja.admin.advertisement.activationFailed)).toBeInTheDocument();
 });
 it("refetches after enrollment conflict instead of restoring privileges", async () => {
  api.principal.mockResolvedValueOnce({ status: "missing" }).mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, status: "suspended" } }); api.activate.mockResolvedValue({ ok: false, status: 409 }); renderPage(); fireEvent.click(await screen.findByRole("button", { name: "利用を開始する" })); expect(await screen.findByText(dictionaries.ja.admin.advertisement.stopped)).toBeInTheDocument();
 });
 it("hides management for a non-manager", async () => {
  api.principal.mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, policies: [] } }); renderPage(); await screen.findByText(dictionaries.ja.admin.advertisement.noPermission); expect(screen.queryByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave })).not.toBeInTheDocument(); expect(api.groups).not.toHaveBeenCalled();
 });
 it("submits successor membership and old manager suspension in one atomic save", async () => {
  renderPage(); await screen.findByText("Successor");
  editSuccessorGroups();
  fireEvent.click(within(screen.getByRole("heading", { name: "Original" }).closest("article")!).getByRole("switch", { name: dictionaries.ja.admin.principalStatus.label }));
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  await waitFor(() => expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ principalGroups: [{ principalGroupIdentifier: id, principalIdentifiers: [id, other] }], principalStatuses: [{ principalIdentifier: id, status: "suspended" }, { principalIdentifier: other, status: "active" }] }), expect.any(String)));
  expect(await screen.findByText("変更を保存しました。")).toBeInTheDocument();
 });
 it("localizes backend administrator protection and never reports success", async () => {
  api.save.mockRejectedValue(Object.assign(new Error("Conflict"), { status: 409, code: "last_active_manager" })); renderPage(); await screen.findByText("Successor"); editSuccessorGroups(); fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave })); expect(await screen.findByText(dictionaries.ja.admin.principalStatus.lastManager)).toBeInTheDocument(); expect(screen.queryByText("変更を保存しました。")).not.toBeInTheDocument();
 });
 it("retains committed-save feedback while removing controls after self-revocation", async () => {
  api.principal.mockResolvedValueOnce(snapshot).mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, policies: [] } }); renderPage(); await screen.findByText("Successor"); editSuccessorGroups(); fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  await waitFor(() => {
   expect(screen.queryByRole("tab")).not.toBeInTheDocument();
   expect(screen.queryByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave })).not.toBeInTheDocument();
   expect(screen.getByText(dictionaries.ja.admin.principalStatus.savedRefreshFailed)).toBeInTheDocument();
  });
   expect(screen.queryByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupEditUserGroups })).not.toBeInTheDocument();
 });
 it("does not replay a committed save when list refresh fails", async () => {
  api.save.mockResolvedValue({ committed: true, refresh: { ok: false, status: 500, message: "Refresh failed" } }); renderPage(); await screen.findByText("Successor"); editSuccessorGroups(); fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave })); await screen.findByText(dictionaries.ja.admin.principalStatus.savedRefreshFailed); fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupRetry })); await screen.findByText("変更を保存しました。"); expect(api.save).toHaveBeenCalledTimes(1);
 });
 it("discards account-A drafts and late save results after switching to B", async () => {
  let finish!: (value: unknown) => void; api.save.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = renderPage(); await screen.findByText("Successor"); editSuccessorGroups(); fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  api.identity = { ...api.identity, accountIdentifier: other }; api.principal.mockResolvedValue({ status: "missing" }); act(() => useAuthStore.setState({ identity: api.identity }));
  await screen.findByRole("button", { name: "利用を開始する" }); await act(async () => finish({ committed: true, refresh: { ok: true, data: list } })); expect(screen.queryByText("Successor")).not.toBeInTheDocument(); expect(screen.queryByText("変更を保存しました。")).not.toBeInTheDocument(); view.unmount();
 });
 it("ignores an account-A principal response that arrives after switching to B", async () => {
  let finish!: (value: unknown) => void;
  api.principal.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue({ status: "missing" });
  renderPage(); await waitFor(() => expect(api.principal).toHaveBeenCalledTimes(1));
  api.identity = { ...api.identity, accountIdentifier: other };
  act(() => useAuthStore.setState({ identity: api.identity }));
  await screen.findByRole("button", { name: "利用を開始する" });
  await act(async () => finish(snapshot));
  expect(screen.queryByText("Successor")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "利用を開始する" })).toBeEnabled();
 });
 it("does not refetch B with an activation result owned by account A", async () => {
  let finish!: (value: unknown) => void;
  api.principal.mockResolvedValue({ status: "missing" }); api.activate.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  renderPage(); fireEvent.click(await screen.findByRole("button", { name: "利用を開始する" }));
  await waitFor(() => expect(api.activate).toHaveBeenCalledTimes(1));
  api.identity = { ...api.identity, accountIdentifier: other };
  act(() => useAuthStore.setState({ identity: api.identity }));
  await screen.findByRole("button", { name: "利用を開始する" });
  const calls = api.principal.mock.calls.length;
  await act(async () => finish({ ok: true }));
  expect(api.principal).toHaveBeenCalledTimes(calls);
  expect(screen.getByRole("button", { name: "利用を開始する" })).toBeEnabled();
 });
 it("initializes a fresh direct-load browser identity before querying private data", async () => {
  useAuthStore.setState({ identity: null, status: "loading", sessionVersion: 0 }); renderPage(); await screen.findByText("Successor"); expect(api.refresh).toHaveBeenCalled();
 });
 it.each([401, 403])("rechecks denied PATCH %s and closes editing", async status => {
  api.save.mockRejectedValue(Object.assign(new Error("Denied"), { status }));
  api.principal.mockResolvedValueOnce(snapshot).mockResolvedValue({ ...snapshot, principal: { ...snapshot.principal, policies: [] } });
  renderPage(); await screen.findByText("Successor"); editSuccessorGroups();
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  await screen.findByText(dictionaries.ja.admin.advertisement.noPermission);
  expect(screen.queryByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave })).not.toBeInTheDocument();
  expect(api.save).toHaveBeenCalledTimes(1);
 });
 it("reports uncommitted save failure and keeps the draft", async () => {
  api.save.mockRejectedValue(new Error(dictionaries.ja.admin.advertisement.saveFailed));
  renderPage(); await screen.findByText("Successor"); editSuccessorGroups();
  fireEvent.click(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave }));
  await screen.findByText(dictionaries.ja.admin.advertisement.saveFailed);
  expect(screen.getByRole("button", { name: dictionaries.ja.admin.wikiPrincipalGroupSave })).toBeEnabled();
  expect(screen.queryByText(dictionaries.ja.admin.advertisement.saved)).not.toBeInTheDocument();
 });
});
