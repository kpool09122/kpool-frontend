import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { AdvertisementClient } from "./AdvertisementClient";
import { useAuthStore } from "@/gateways/auth/authStore";
const id = "33333333-3333-4333-8333-333333333333";
const other = "44444444-4444-4444-8444-444444444444";
const api = vi.hoisted(() => ({ path: "/admin/advertisement/advertisements", push: vi.fn(), list: vi.fn(), detail: vi.fn(), create: vi.fn(), principal: vi.fn(), images: vi.fn(), identity: { identityIdentifier: "33333333-3333-4333-8333-333333333333", accountIdentifier: "33333333-3333-4333-8333-333333333333", accountPrincipalIdentifier: "33333333-3333-4333-8333-333333333333", email: "member@example.com", language: "ja", identityName: "Member", accountType: "corporation", accountPrincipalStatus: "active" as const, account: { status: "active" } } }));
vi.mock("next/navigation", () => ({ usePathname: () => api.path, useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: api.push }) }));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, t: dictionaries.ja.admin, locale: "ja" }) }));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal }));
vi.mock("@/gateways/advertisement/advertisements", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisements")>(), fetchAdvertisements: api.list, fetchAdvertisement: api.detail, createAdvertisement: api.create }));
vi.mock("@/gateways/advertisement/advertisementImages", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementImages")>(), fetchAdvertisementImages: api.images, fetchAdvertisementImageBlob: async () => null }));
const item = { advertisementIdentifier: id, wikiIdentifier: id, imageIdentifier: id, imageUrl: "https://untrusted.test", cpc: 20, budget: 1234, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", status: "unpublished", destinationUrl: "https://example.com", autoRenew: true };
const snapshot = (actions = ["advertisement_read", "advertisement_create", "image_read"]) => ({ status: "available", principal: { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions, resourceTypes: ["advertisement", "image"], condition: null }] }] } });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); const tree = () => <QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>; const view = render(tree()); return { ...view, tree, client }; }
beforeEach(() => { vi.clearAllMocks(); api.path = "/admin/advertisement/advertisements"; api.identity.accountIdentifier = id; useAuthStore.setState({ status: "authenticated", identity: api.identity, sessionVersion: 1 }); api.principal.mockResolvedValue(snapshot()); api.list.mockResolvedValue({ advertisements: [item], nextCursor: null }); api.detail.mockResolvedValue(item); api.images.mockResolvedValue({ images: [{ imageIdentifier: id, uploadedAt: item.startsAt }], nextCursor: null }); });
afterEach(cleanup);
function fillForm() {
  for (const [name,value] of [["掲載先 Wiki ID",id],["遷移先 URL","https://example.com"],["CPC (USD)","0.20"],["上限予算 (USD)","12.34"],["開始日時","2026-12-23T00:00"],["終了日時","2026-12-24T00:00"]]) fireEvent.change(screen.getByLabelText(name), { target: { value } });
  fireEvent.click(screen.getByRole("radio"));
}
it("cancels a pending create on account switch and ignores its late success", async () => {
  api.path += "/new"; let finish!: (value: { ok: true; identifier: string }) => void;
  api.create.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = mount(); await screen.findByRole("radio"); fillForm();
  fireEvent.click(screen.getByRole("button", { name: "非公開で保存" })); await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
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
 view.unmount(); api.principal.mockResolvedValue(snapshot(["advertisement_create"])); mount(); await screen.findByText("自社画像の選択には画像閲覧権限が必要です。"); expect(api.images).not.toHaveBeenCalled(); expect(screen.getByRole("button", { name: "非公開で保存" })).toBeDisabled();
});
it("renders unpublished list and detail links without exposing edit/publish controls", async () => { mount(); expect(await screen.findByText("未公開")).toBeVisible(); expect(screen.getByRole("link", { name: id })).toHaveAttribute("href", `/admin/advertisement/advertisements/${id}`); expect(screen.getByRole("link", { name: "非公開広告を作成" })).toBeVisible(); });
it("preserves input on 422, navigates after create and invalidates list", async () => {
 api.path += "/new"; api.create.mockResolvedValueOnce({ ok: false, status: 422 }).mockResolvedValueOnce({ ok: true, identifier: id }); const view = mount(); const invalidate = vi.spyOn(view.client, "invalidateQueries");
 await screen.findByLabelText("掲載先 Wiki ID");
 for (const [name,value] of [["掲載先 Wiki ID",id],["遷移先 URL","https://example.com"],["CPC (USD)","0.20"],["上限予算 (USD)","12.34"],["開始日時","2026-12-23T00:00"],["終了日時","2026-12-24T00:00"]]) fireEvent.change(screen.getByLabelText(name), { target: { value } });
 fireEvent.click(await screen.findByRole("radio")); fireEvent.click(screen.getByRole("button", { name: "非公開で保存" }));
 await screen.findByText("入力内容を確認してください。入力は保持されています。"); expect(screen.getByLabelText("遷移先 URL")).toHaveValue("https://example.com");
 fireEvent.click(screen.getByRole("button", { name: "非公開で保存" })); await waitFor(() => expect(api.push).toHaveBeenCalledWith(`/admin/advertisement/advertisements/${id}`));
 expect(invalidate).toHaveBeenCalledWith({ queryKey: ["advertisement-records", expect.any(String)] });
});
it("reads saved detail including URL and auto renewal", async () => { api.path += `/${id}`; mount(); expect(await screen.findByText("https://example.com")).toBeVisible(); expect(screen.getByText("未公開")).toBeVisible(); expect(screen.getByText("有効")).toBeVisible(); });
it.each([[[]], [["advertisement_create"]]])("denies direct detail reads without read grants %j", async actions => { api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(actions)); mount(); await screen.findByText("広告を閲覧する権限がありません。"); expect(api.detail).not.toHaveBeenCalled(); });
it("hides create for read-only principals", async () => { api.principal.mockResolvedValue(snapshot(["advertisement_read"])); mount(); await screen.findByText("未公開"); expect(screen.queryByRole("link", { name: "非公開広告を作成" })).not.toBeInTheDocument(); });
it("discards old-account detail on account switch", async () => {
 api.path += `/${id}`; const view = mount(); await screen.findByText("https://example.com");
 act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree()); expect(screen.queryByText("https://example.com")).not.toBeInTheDocument();
});
