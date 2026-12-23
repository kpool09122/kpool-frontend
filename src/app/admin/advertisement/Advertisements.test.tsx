import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { AdvertisementClient } from "./AdvertisementClient";
import { useAuthStore } from "@/gateways/auth/authStore";
const id = "33333333-3333-4333-8333-333333333333";
const other = "44444444-4444-4444-8444-444444444444";
const searchWikis = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ path: "/admin/advertisement/advertisements", push: vi.fn(), list: vi.fn(), detail: vi.fn(), create: vi.fn(), principal: vi.fn(), images: vi.fn(), identity: { identityIdentifier: "33333333-3333-4333-8333-333333333333", accountIdentifier: "33333333-3333-4333-8333-333333333333", accountPrincipalIdentifier: "33333333-3333-4333-8333-333333333333", email: "member@example.com", language: "ja", identityName: "Member", accountType: "corporation", accountPrincipalStatus: "active" as const, account: { status: "active" } } }));
vi.mock("next/navigation", () => ({ usePathname: () => api.path, useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: api.push }) }));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, t: dictionaries.ja.admin, locale: "ja" }) }));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal }));
vi.mock("@/gateways/advertisement/advertisements", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisements")>(), fetchAdvertisements: api.list, fetchAdvertisement: api.detail, createAdvertisement: api.create }));
vi.mock("@/gateways/advertisement/advertisementImages", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementImages")>(), fetchAdvertisementImages: api.images, fetchAdvertisementImageBlob: async () => null }));
vi.mock("@/gateways/wiki/translationSetMasterSearchBrowserApi", () => ({ fetchAllTranslationSetMasterSearch: searchWikis }));
const item = { advertisementIdentifier: id, wikiIdentifier: id, wikiName: "TWICE", imageIdentifier: id, imageUrl: "https://untrusted.test", mobileImageIdentifier: other, mobileImageUrl: "https://untrusted.test/mobile", cpc: 20, budget: 1234, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", status: "unpublished", destinationUrl: "https://example.com", autoRenew: true };
const snapshot = (actions = ["advertisement_read", "advertisement_create", "image_read"]) => ({ status: "available", principal: { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions, resourceTypes: ["advertisement", "image"], condition: null }] }] } });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); const tree = () => <QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>; const view = render(tree()); return { ...view, tree, client }; }
beforeEach(() => { vi.clearAllMocks(); api.path = "/admin/advertisement/advertisements"; api.identity.accountIdentifier = id; useAuthStore.setState({ status: "authenticated", identity: api.identity, sessionVersion: 1 }); api.principal.mockResolvedValue(snapshot()); api.list.mockResolvedValue({ advertisements: [item], nextCursor: null }); api.detail.mockResolvedValue(item); api.images.mockResolvedValue({ images: [{ imageIdentifier: id, uploadedAt: item.startsAt }, { imageIdentifier: other, uploadedAt: item.endsAt }], nextCursor: null }); });
afterEach(cleanup);
async function selectTargetWiki() {
  const wiki = { wikiIdentifier: other, name: "TWICE", slug: "gr-twice", language: "ja" };
  searchWikis.mockResolvedValue({ translationSetMasters: [{ translationSetIdentifier: id, displayWiki: wiki, wikis: [wiki] }] });
  const search = screen.getByRole("combobox", { name: "掲載先 Wiki" });
  fireEvent.change(search, { target: { value: "twice" } });
  fireEvent.keyDown(search, { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: "TWICE ja" }));
  return search;
}
async function fillForm() {
  for (const [name,value] of [["遷移先 URL","https://example.com"],["CPC (USD)","0.20"],["上限予算 (USD)","12.34"],["開始日時","2026-12-23T00:00"],["終了日時","2026-12-24T00:00"]]) fireEvent.change(screen.getByLabelText(name), { target: { value } });
  fireEvent.click((await screen.findAllByRole("radio", { name: /^PC 用画像/ }))[0]);
  fireEvent.click(screen.getAllByRole("radio", { name: /^モバイル用画像/ })[1]);
  return selectTargetWiki();
}
it("cancels a pending create on account switch and ignores its late success", async () => {
  api.path += "/new"; let finish!: (value: { ok: true; identifier: string }) => void;
  api.create.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = mount(); await screen.findByRole("combobox", { name: "掲載先 Wiki" }); await fillForm();
  fireEvent.click(screen.getByRole("button", { name: "下書きを作成" })); await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
  const signal = api.create.mock.calls[0][1].signal as AbortSignal;
  act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree());
  expect(signal.aborted).toBe(true);
  await act(async () => finish({ ok: true, identifier: id })); expect(api.push).not.toHaveBeenCalled(); expect(screen.queryByDisplayValue("https://example.com")).not.toBeInTheDocument();
});
it("discards a late list response after account switch", async () => {
  let finish!: (value: unknown) => void;
  api.list.mockImplementation(() => new Promise(resolve => { finish = resolve; })); const view = mount();
  await screen.findByText("広告を読み込み中…"); const signal = api.list.mock.calls[0][0].signal as AbortSignal;
  act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree());
  expect(signal.aborted).toBe(true); await act(async () => finish({ advertisements: [item], nextCursor: null })); expect(screen.queryByText("未公開")).not.toBeInTheDocument();
});
it("shows load failure, retries and renders the empty list", async () => {
 api.list.mockRejectedValueOnce(Object.assign(new Error("failed"), { status: 500 })).mockResolvedValue({ advertisements: [], nextCursor: null }); mount();
 await screen.findByText("広告を取得できませんでした。"); fireEvent.click(screen.getByRole("button", { name: "再取得" })); await screen.findByText("広告はありません。");
});
it.each([401,403])("removes cached list data after a %i refetch", async status => {
 const view = mount(); await screen.findByText("未公開"); api.list.mockRejectedValue(Object.assign(new Error("denied"), { status }));
 await act(async () => { await view.client.refetchQueries({ queryKey: ["advertisement-records"] }); });
 await screen.findByText("広告を閲覧する権限がありません。"); expect(screen.queryByText("未公開")).not.toBeInTheDocument();
});
it("denies create direct access and does not fetch images without image permission", async () => {
 api.path += "/new"; api.principal.mockResolvedValue(snapshot(["advertisement_read"])); const view = mount(); await screen.findByText("広告を作成する権限がありません。"); expect(api.images).not.toHaveBeenCalled();
 view.unmount(); api.principal.mockResolvedValue(snapshot(["advertisement_create"])); mount(); await screen.findByText("自社画像の選択には画像閲覧権限が必要です。"); expect(api.images).not.toHaveBeenCalled(); expect(screen.getByRole("button", { name: "下書きを作成" })).toBeDisabled();
});
it("renders each advertisement in one row without image previews", async () => {
  mount();
  const row = await screen.findByRole("row", { name: /TWICE.*未公開/ });
  expect(row).toHaveTextContent("$0.20");
  expect(row).toHaveTextContent("$12.34");
  expect(screen.getByRole("link", { name: item.wikiName })).toHaveAttribute("href", `/admin/advertisement/advertisements/${id}`);
  expect(screen.queryByText(id)).not.toBeInTheDocument();
  expect(screen.queryByText("PC 用画像")).not.toBeInTheDocument();
  expect(screen.queryByText("モバイル用画像")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "新規作成" })).toHaveAttribute("href", "/admin/advertisement/advertisements/new");
});
it("preserves input on 422, navigates after create and invalidates list", async () => {
 api.path += "/new"; api.create.mockResolvedValueOnce({ ok: false, status: 422 }).mockResolvedValueOnce({ ok: true, identifier: id }); const view = mount(); const invalidate = vi.spyOn(view.client, "invalidateQueries");
 await screen.findByRole("combobox", { name: "掲載先 Wiki" });
 expect(screen.getByRole("link", { name: "広告一覧に戻る" })).toHaveAttribute("href", "/admin/advertisement/advertisements");
 const search = await fillForm();
 const submit = screen.getByRole("button", { name: "下書きを作成" });
 expect(screen.getAllByRole("radio", { name: /^PC 用画像.*登録日時/ })[0]).toBeChecked();
 expect(screen.getAllByRole("radio", { name: /^モバイル用画像.*登録日時/ })[1]).toBeChecked();
 expect(screen.queryByText(id)).not.toBeInTheDocument();
 fireEvent.change(search, { target: { value: "another wiki" } });
 expect(submit).toBeDisabled();
 await selectTargetWiki();
 fireEvent.click(submit);
 expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ wikiIdentifier: other, imageIdentifier: id, mobileImageIdentifier: other }), expect.anything());
 await screen.findByText("入力内容を確認してください。入力は保持されています。"); expect(screen.getByLabelText("遷移先 URL")).toHaveValue("https://example.com");
 expect(search).toHaveValue("TWICE");
 fireEvent.click(submit); await waitFor(() => expect(api.push).toHaveBeenCalledWith(`/admin/advertisement/advertisements/${id}`));
 expect(invalidate).toHaveBeenCalledWith({ queryKey: ["advertisement-records", expect.any(String)] });
});
it.each([item.wikiName, null])("reads saved detail with Wiki name %s, hiding raw IDs", async wikiName => {
  api.path += `/${id}`;
  api.detail.mockResolvedValue({ ...item, wikiName });
  mount();
  expect(await screen.findByRole("heading", { name: wikiName ?? "Wiki 名未設定" })).toBeVisible();
  expect(screen.queryByText(id)).not.toBeInTheDocument();
  expect(screen.getByText("PC 用画像")).toBeVisible();
  expect(screen.getByText("モバイル用画像")).toBeVisible();
  expect(screen.getByText("https://example.com")).toBeVisible();
  expect(screen.getByText("未公開")).toBeVisible();
  expect(screen.getByText("有効")).toBeVisible();
});
it.each([[[]], [["advertisement_create"]]])("denies direct detail reads without read grants %j", async actions => { api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(actions)); mount(); await screen.findByText("広告を閲覧する権限がありません。"); expect(api.detail).not.toHaveBeenCalled(); });
it("hides create for read-only principals", async () => { api.principal.mockResolvedValue(snapshot(["advertisement_read"])); mount(); await screen.findByText("未公開"); expect(screen.queryByRole("link", { name: "新規作成" })).not.toBeInTheDocument(); });
it("discards old-account detail on account switch", async () => {
 api.path += `/${id}`; const view = mount(); await screen.findByText("https://example.com");
 act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree()); expect(screen.queryByText("https://example.com")).not.toBeInTheDocument();
});
