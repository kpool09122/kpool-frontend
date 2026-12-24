import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { AdvertisementClient } from "./AdvertisementClient";
import { useAuthStore } from "@/gateways/auth/authStore";
const id = "33333333-3333-4333-8333-333333333333";
const other = "44444444-4444-4444-8444-444444444444";
const searchWikis = vi.hoisted(() => vi.fn());
const imageBlob = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({ path: "/admin/advertisement/advertisements", push: vi.fn(), list: vi.fn(), detail: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn(), principal: vi.fn(), images: vi.fn(), identity: { identityIdentifier: "33333333-3333-4333-8333-333333333333", accountIdentifier: "33333333-3333-4333-8333-333333333333", accountPrincipalIdentifier: "33333333-3333-4333-8333-333333333333", email: "member@example.com", language: "ja", identityName: "Member", accountType: "corporation", accountPrincipalStatus: "active" as const, account: { status: "active" } } }));
vi.mock("next/navigation", () => ({ usePathname: () => api.path.split("?")[0], useSearchParams: () => new URLSearchParams(api.path.split("?")[1]), useRouter: () => ({ push: api.push }) }));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, t: dictionaries.ja.admin, locale: "ja" }) }));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal }));
vi.mock("@/gateways/advertisement/advertisements", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisements")>(), fetchAdvertisements: api.list, fetchAdvertisement: api.detail, createAdvertisement: api.create, updateAdvertisement: api.update, deleteAdvertisement: api.delete }));
vi.mock("@/gateways/advertisement/advertisementImages", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementImages")>(), fetchAdvertisementImages: api.images, fetchAdvertisementImageBlob: imageBlob }));
vi.mock("@/gateways/wiki/translationSetMasterSearchBrowserApi", () => ({ fetchAllTranslationSetMasterSearch: searchWikis }));
const item = { advertisementIdentifier: id, wikiIdentifier: id, wikiName: "TWICE", imageIdentifier: id, imageUrl: "https://untrusted.test", mobileImageIdentifier: other, mobileImageUrl: "https://untrusted.test/mobile", cpc: 20, budget: 1234, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", status: "unpublished", destinationUrl: "https://example.com", autoRenew: true };
const snapshot = (actions = ["advertisement_read", "advertisement_create", "image_read"]) => ({ status: "available", principal: { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [{ policyIdentifier: id, name: "Administrator", statements: [{ effect: "allow", actions, resourceTypes: ["advertisement", "image"], condition: null }] }] } });
function mount() { const client = new QueryClient({ defaultOptions: { queries: { retry: false } } }); const tree = () => <QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>; const view = render(tree()); return { ...view, tree, client }; }
beforeEach(() => { vi.setSystemTime(new Date("2026-12-21T12:00:00Z")); vi.clearAllMocks(); imageBlob.mockResolvedValue(null); api.path = "/admin/advertisement/advertisements"; api.identity.accountIdentifier = id; useAuthStore.setState({ status: "authenticated", identity: api.identity, sessionVersion: 1 }); api.principal.mockResolvedValue(snapshot()); api.list.mockResolvedValue({ advertisements: [item], nextCursor: null }); api.detail.mockResolvedValue(item); api.images.mockResolvedValue({ images: [{ imageIdentifier: id, uploadedAt: item.startsAt }, { imageIdentifier: other, uploadedAt: item.endsAt }], nextCursor: null }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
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
 view.unmount(); api.principal.mockResolvedValue(snapshot(["advertisement_create"])); mount(); await screen.findByText("画像の選択には画像閲覧権限が必要です。"); expect(api.images).not.toHaveBeenCalled(); expect(screen.getByRole("button", { name: "下書きを作成" })).toBeDisabled();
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
 const backendMessage = "この掲載期間は選択できません。";
 api.path += "/new"; api.create.mockResolvedValueOnce({ ok: false, status: 422, messages: [backendMessage] }).mockResolvedValueOnce({ ok: true, identifier: id }); const view = mount(); const invalidate = vi.spyOn(view.client, "invalidateQueries");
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
 const start = screen.getByLabelText("開始日時");
 fireEvent.change(start, { target: { value: "2026-12-23T00:00:38" } });
 expect(start).toHaveValue("2026-12-23T00:00");
 const budget = screen.getByLabelText("上限予算 (USD)");
 const cpc = screen.getByLabelText("CPC (USD)");
 const end = screen.getByLabelText("終了日時");
 fireEvent.change(cpc, { target: { value: "0.25" } });
 fireEvent.change(budget, { target: { value: "0.20" } });
 fireEvent.change(end, { target: { value: "2026-12-23T00:00" } });
 fireEvent.submit(end.closest("form")!);
 expect(screen.getByRole("alert")).toHaveTextContent("上限予算は CPC 以上にしてください。");
 expect(screen.getByRole("alert")).toHaveTextContent("終了日時は開始日時より後にしてください。");
 expect(api.create).not.toHaveBeenCalled();
 fireEvent.change(cpc, { target: { value: "0.20" } });
 fireEvent.change(budget, { target: { value: "12.34" } });
 fireEvent.change(end, { target: { value: "2027-01-23T00:01" } });
 fireEvent.submit(end.closest("form")!);
 expect(screen.getByRole("alert")).toHaveTextContent("配信期間は開始日時から1か月以内にしてください。");
 expect(api.create).not.toHaveBeenCalled();
 fireEvent.change(end, { target: { value: "2026-12-24T00:00" } });
 fireEvent.change(start, { target: { value: "2026-12-20T00:00" } });
 fireEvent.submit(start.closest("form")!);
 expect(screen.getByRole("alert")).toHaveTextContent("開始日時は現在以降にしてください。");
 expect(api.create).not.toHaveBeenCalled();
 fireEvent.change(start, { target: { value: "2026-12-23T00:00" } });
 fireEvent.click(submit);
 expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ wikiIdentifier: other, imageIdentifier: id, mobileImageIdentifier: other, startsAt: new Date("2026-12-23T00:00").toISOString().replace(".000Z", "Z") }), expect.anything());
 await screen.findByText(backendMessage); expect(screen.getByLabelText("遷移先 URL")).toHaveValue("https://example.com");
 expect(search).toHaveValue("TWICE");
 fireEvent.click(submit); await waitFor(() => expect(api.push).toHaveBeenCalledWith(`/admin/advertisement/advertisements/${id}`));
 expect(invalidate).toHaveBeenCalledWith({ queryKey: ["advertisement-records", expect.any(String)] });
});
it.each([item.wikiName, null])("reads saved detail with Wiki name %s, hiding raw IDs", async wikiName => {
  api.path += `/${id}`;
  api.detail.mockResolvedValue({ ...item, wikiName });
  mount();
  expect(await screen.findByRole("heading", { name: wikiName ?? "Wiki 名未設定" })).toBeVisible();
  expect(screen.getByRole("link", { name: /^一覧に戻る$/ })).toHaveAttribute("href", "/admin/advertisement/advertisements");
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

it("offers a return to the list while editing and saves directly", async () => {
 api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_update", "image_read"]));
 vi.setSystemTime(new Date("2026-12-24T12:00:00Z"));
 const scheduled = { ...item, startsAt: "2026-12-23T00:00:38Z", endsAt: "2026-12-24T00:00:42Z" };
 api.detail.mockResolvedValue(scheduled);
 mount(); await screen.findByText("https://example.com");
 fireEvent.click(screen.getByRole("button", { name: "編集" }));
 expect(screen.getByRole("heading", { name: /^広告の編集$/ })).toBeVisible();
 expect(screen.queryByRole("heading", { name: /^広告詳細$/ })).not.toBeInTheDocument();
 const wikiSearch = screen.getByRole("combobox", { name: "掲載先 Wiki" });
 expect(wikiSearch).toHaveValue(item.wikiName);
 expect(wikiSearch).toBeDisabled();
 expect(screen.getByLabelText("遷移先 URL")).toHaveValue(item.destinationUrl);
 expect(screen.queryByRole("button", { name: /^キャンセル$/ })).not.toBeInTheDocument();
 expect(screen.getByRole("link", { name: /^一覧に戻る$/ })).toHaveAttribute("href", "/admin/advertisement/advertisements");
 const start = screen.getByLabelText<HTMLInputElement>("開始日時");
 const savedStart = start.value;
 expect(start).not.toHaveAttribute("min");
 fireEvent.change(start, { target: { value: "2026-12-20T00:00" } });
 fireEvent.submit(start.closest("form")!);
 expect(screen.getByRole("alert")).toHaveTextContent("開始日時は現在以降にしてください。");
 expect(api.update).not.toHaveBeenCalled();
 fireEvent.change(start, { target: { value: savedStart } });
 fireEvent.change(screen.getByLabelText("遷移先 URL"), { target: { value: "https://updated.example.com" } });
 api.update.mockResolvedValue({ ok: true, advertisement: { ...item, destinationUrl: "https://updated.example.com" } });
 fireEvent.click(screen.getByRole("button", { name: "保存" }));
 await screen.findByText("https://updated.example.com");
 expect(screen.getByRole("heading", { name: /^広告詳細$/ })).toBeVisible();
 expect(api.update).toHaveBeenCalledWith(id, expect.objectContaining({ imageIdentifier: id, mobileImageIdentifier: other, cpc: 20, startsAt: scheduled.startsAt, endsAt: scheduled.endsAt }), expect.anything());
 expect(api.create).not.toHaveBeenCalled();
});

it("confirms deletion, cancels safely, prevents duplicate submission and returns to list", async () => {
 api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_delete"]));
 const view = mount(); await screen.findByText(item.destinationUrl);
 fireEvent.click(screen.getByRole("button", { name: /^削除$/ }));
 const dialog = screen.getByRole("dialog", { name: /^広告を削除$/ });
 expect(dialog).not.toHaveTextContent("TWICE");
 expect(dialog).not.toHaveTextContent(item.destinationUrl);
 expect(dialog).toHaveAccessibleDescription("一度削除すると元に戻せません。削除してもよろしいですか？");
 fireEvent.click(screen.getByRole("button", { name: "キャンセル" })); expect(api.delete).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole("button", { name: /^削除$/ }));
 let finish!: (value: unknown) => void;
 api.delete.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
 const invalidate = vi.spyOn(view.client, "invalidateQueries");
 const confirm = screen.getByRole("button", { name: "削除する" }); fireEvent.click(confirm); fireEvent.click(confirm);
 await waitFor(() => expect(api.delete).toHaveBeenCalledTimes(1));
 await act(async () => finish({ ok: true }));
 expect(api.push).toHaveBeenCalledWith("/admin/advertisement/advertisements"); expect(invalidate).toHaveBeenCalled();
});

it.each(["active", "stopped", "unpublished"])("hides unavailable operations for %s and read-only permission", async status => {
 api.path += `/${id}`; api.detail.mockResolvedValue({ ...item, status });
 api.principal.mockResolvedValue(snapshot(status === "unpublished" ? ["advertisement_read"] : ["advertisement_read", "advertisement_update", "advertisement_delete"]));
 mount(); await screen.findByText(item.destinationUrl);
 expect(screen.queryByRole("button", { name: "編集" })).not.toBeInTheDocument(); expect(screen.queryByRole("button", { name: /^削除$/ })).not.toBeInTheDocument();
});
it.each([403,409,422,500])("preserves edit values and displays save error %i", async status => {
 api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_update"])); api.update.mockResolvedValue({ ok: false, status });
 mount(); await screen.findByText(item.destinationUrl); fireEvent.click(screen.getByRole("button", { name: "編集" }));
 fireEvent.change(screen.getByLabelText("遷移先 URL"), { target: { value: "https://retained.example.com" } });
 fireEvent.click(screen.getByRole("button", { name: "保存" }));
 const text = dictionaries.ja.admin.advertisement.records;
 await screen.findByText(status === 403 ? text.mutationForbidden : status === 409 ? text.conflict : status === 422 ? text.invalid : text.saveFailed);
 expect(screen.getByLabelText("遷移先 URL")).toHaveValue("https://retained.example.com");
 expect(api.push).not.toHaveBeenCalled();
});
it.each([403,409,404,500])("displays deletion error %i without leaving detail", async status => {
 api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_delete"])); api.delete.mockResolvedValue({ ok: false, status });
 mount(); await screen.findByText(item.destinationUrl); fireEvent.click(screen.getByRole("button", { name: /^削除$/ })); fireEvent.click(screen.getByRole("button", { name: "削除する" }));
 const text = dictionaries.ja.admin.advertisement.records;
 await screen.findByText(status === 403 ? text.mutationForbidden : status === 409 ? text.conflict : status === 404 ? text.missing : text.deleteFailed);
 expect(api.push).not.toHaveBeenCalled(); expect(screen.getByRole("dialog")).toBeVisible();
});
it.each(["update", "delete"] as const)("aborts %s and ignores late result after account/session switch", async operation => {
 api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_update", "advertisement_delete"]));
 let finish!: (value: unknown) => void; api[operation].mockImplementation(() => new Promise(resolve => { finish = resolve; }));
 const view = mount(); await screen.findByText(item.destinationUrl);
 fireEvent.click(screen.getByRole("button", { name: operation === "update" ? /^編集$/ : /^削除$/ }));
 const submit = screen.getByRole("button", { name: operation === "update" ? "保存" : "削除する" }); fireEvent.click(submit); fireEvent.click(submit);
 await waitFor(() => expect(api[operation]).toHaveBeenCalledTimes(1));
 const signal = api[operation].mock.calls[0][operation === "update" ? 2 : 1].signal as AbortSignal;
 const setData = vi.spyOn(view.client, "setQueryData"); const invalidate = vi.spyOn(view.client, "invalidateQueries");
 act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree());
 expect(signal.aborted).toBe(true); await act(async () => finish({ ok: true, advertisement: { ...item, destinationUrl: "https://late.example.com" } }));
 expect(api.push).not.toHaveBeenCalled(); expect(setData).not.toHaveBeenCalled(); expect(invalidate).not.toHaveBeenCalled(); expect(screen.queryByDisplayValue(item.destinationUrl)).not.toBeInTheDocument(); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("saves changed image, USD, period and auto-renew fields using update only", async () => {
 api.path += `/${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_update", "image_read"]));
 api.update.mockResolvedValue({ ok: true, advertisement: { ...item, imageIdentifier: other, mobileImageIdentifier: id, cpc: 25, budget: 1000, autoRenew: false } });
 mount(); await screen.findByText(item.destinationUrl); fireEvent.click(screen.getByRole("button", { name: "編集" }));
 fireEvent.click((await screen.findAllByRole("radio", { name: /^PC 用画像/ }))[1]); fireEvent.click(screen.getAllByRole("radio", { name: /^モバイル用画像/ })[0]);
 fireEvent.change(screen.getByLabelText("CPC (USD)"), { target: { value: "0.25" } });
 fireEvent.change(screen.getByLabelText("上限予算 (USD)"), { target: { value: "10.00" } });
 fireEvent.change(screen.getByLabelText("開始日時"), { target: { value: "2027-01-01T10:20:30" } });
 fireEvent.change(screen.getByLabelText("終了日時"), { target: { value: "2027-01-02T10:20:30" } });
 fireEvent.click(screen.getByLabelText("自動更新")); fireEvent.click(screen.getByRole("button", { name: "保存" }));
 await waitFor(() => expect(api.update).toHaveBeenCalledWith(id, expect.objectContaining({ imageIdentifier: other, mobileImageIdentifier: id, cpc: 25, budget: 1000, autoRenew: false, startsAt: new Date("2027-01-01T10:20").toISOString().replace(".000Z", "Z"), endsAt: new Date("2027-01-02T10:20").toISOString().replace(".000Z", "Z") }), expect.anything()));
 expect(api.create).not.toHaveBeenCalled();
});

it("opens duplication as an editable new draft and creates only after saving", async () => {
 api.path += `/${id}`;
 api.create.mockResolvedValue({ ok: true, identifier: other });
 const view = mount(); await screen.findByText(item.destinationUrl);
 const duplicate = screen.getByRole("link", { name: "複製" });
 expect(duplicate).toHaveAttribute("href", `/admin/advertisement/advertisements/new?duplicateFrom=${id}`);
 api.path = duplicate.getAttribute("href")!; view.rerender(view.tree());
 const url = await screen.findByLabelText("遷移先 URL");
 expect(url).toHaveValue(item.destinationUrl);
 expect(screen.getByRole("combobox", { name: "掲載先 Wiki" })).toHaveValue(item.wikiName);
 expect(screen.getByRole("combobox", { name: "掲載先 Wiki" })).toBeEnabled();
 expect(screen.getByLabelText("CPC (USD)")).toHaveValue("0.20");
 expect(screen.getByLabelText("上限予算 (USD)")).toHaveValue("12.34");
 expect(screen.getByLabelText("開始日時")).not.toHaveValue("");
 expect(screen.getByLabelText("自動更新")).toBeChecked();
 expect(api.create).not.toHaveBeenCalled(); expect(api.update).not.toHaveBeenCalled();
 fireEvent.change(url, { target: { value: "https://changed.example.com" } });
 fireEvent.click(screen.getByRole("button", { name: "下書きを作成" }));
 await waitFor(() => expect(api.push).toHaveBeenCalledWith(`/admin/advertisement/advertisements/${other}`));
 expect(api.create).toHaveBeenCalledWith({ wikiIdentifier: id, imageIdentifier: id, mobileImageIdentifier: other, destinationUrl: "https://changed.example.com", cpc: 20, budget: 1234, startsAt: item.startsAt, endsAt: item.endsAt, autoRenew: true }, expect.anything());
 expect(api.update).not.toHaveBeenCalled(); expect(api.delete).not.toHaveBeenCalled();
 expect(item.destinationUrl).toBe("https://example.com");
});

it.each(["active", "stopped", "unpublished"])("allows duplicating readable %s advertisements without update grants", async status => {
 api.path += `/${id}`; api.detail.mockResolvedValue({ ...item, status }); mount();
 expect(await screen.findByRole("link", { name: "複製" })).toBeVisible();
 expect(screen.queryByRole("button", { name: "編集" })).not.toBeInTheDocument();
});
it.each([["advertisement_read"], ["advertisement_create"]])("denies duplication without both read and create grants: %j", async action => {
 api.path += `/new?duplicateFrom=${id}`; api.principal.mockResolvedValue(snapshot([action])); mount();
 await screen.findByText(action === "advertisement_read" ? "広告を作成する権限がありません。" : "広告を閲覧する権限がありません。");
 expect(api.detail).not.toHaveBeenCalled(); expect(api.create).not.toHaveBeenCalled();
});
it.each([
 ["2026-12-20T00:00:00Z", "2026-12-24T00:00:00Z"],
 ["2026-12-23T00:00:00Z", "2026-12-23T00:00:00Z"],
 ["2026-12-23T00:00:00Z", "2027-01-24T00:00:00Z"],
])("clears a non-creatable duplicate period %s to %s", async (startsAt, endsAt) => {
 api.path += `/new?duplicateFrom=${id}`; api.detail.mockResolvedValue({ ...item, startsAt, endsAt }); mount();
 await screen.findByLabelText("開始日時");
 expect(screen.getByLabelText("開始日時")).toHaveValue(""); expect(screen.getByLabelText("終了日時")).toHaveValue("");
 expect(screen.getByText(dictionaries.ja.admin.advertisement.records.duplicatePeriodReset)).toBeVisible();
 expect(screen.getByLabelText("遷移先 URL")).toHaveValue(item.destinationUrl);
 fireEvent.submit(screen.getByLabelText("開始日時").closest("form")!); expect(api.create).not.toHaveBeenCalled();
});
it.each([403,404,500])("shows duplication fetch error %i and retries without creating", async status => {
 api.path += `/new?duplicateFrom=${id}`; api.detail.mockRejectedValueOnce(Object.assign(new Error("private trace"), { status })); mount();
 await screen.findByRole("button", { name: "再取得" });
 expect(screen.queryByRole("button", { name: "下書きを作成" })).not.toBeInTheDocument();
 expect(screen.queryByText("private trace")).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole("button", { name: "再取得" }));
 await screen.findByDisplayValue(item.destinationUrl); expect(api.create).not.toHaveBeenCalled();
});
it("discards duplicate input when the source changes or normal creation opens", async () => {
 api.path += `/new?duplicateFrom=${id}`; const view = mount(); await screen.findByDisplayValue(item.destinationUrl);
 fireEvent.change(screen.getByLabelText("遷移先 URL"), { target: { value: "https://dirty.example.com" } });
 let finish!: (value: unknown) => void; api.detail.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
 api.path = `/admin/advertisement/advertisements/new?duplicateFrom=${other}`; view.rerender(view.tree());
 expect(screen.queryByLabelText("遷移先 URL")).not.toBeInTheDocument();
 await waitFor(() => expect(api.detail).toHaveBeenCalledWith(other, expect.anything()));
 await act(async () => finish({ ...item, advertisementIdentifier: other, wikiName: "New Wiki", destinationUrl: "https://new.example.com" }));
 expect(await screen.findByDisplayValue("https://new.example.com")).toBeVisible();
 expect(screen.getByRole("combobox", { name: "掲載先 Wiki" })).toHaveValue("New Wiki");
 api.path = "/admin/advertisement/advertisements/new"; view.rerender(view.tree());
 expect(screen.getByLabelText("遷移先 URL")).toHaveValue("");
 expect(screen.getByLabelText("CPC (USD)")).toHaveValue("");
 expect(screen.getByRole("combobox", { name: "掲載先 Wiki" })).toHaveValue("");
 expect(screen.getByLabelText("自動更新")).not.toBeChecked();
});
it("cancels a duplicate-source fetch on account switch and discards its late response", async () => {
 api.path += `/new?duplicateFrom=${id}`; let finish!: (value: unknown) => void;
 api.detail.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const view = mount();
 await waitFor(() => expect(api.detail).toHaveBeenCalledTimes(1)); const signal = api.detail.mock.calls[0][1].signal as AbortSignal;
 act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree());
 expect(signal.aborted).toBe(true); await act(async () => finish(item));
 expect(screen.queryByDisplayValue(item.destinationUrl)).not.toBeInTheDocument(); expect(api.create).not.toHaveBeenCalled();
});
it("clears hydrated duplicate input after a session boundary and aborts its pending save", async () => {
 api.path += `/new?duplicateFrom=${id}`; let finish!: (value: unknown) => void;
 api.create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const view = mount();
 await screen.findByDisplayValue(item.destinationUrl); fireEvent.click(screen.getByRole("button", { name: "下書きを作成" }));
 await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1)); const signal = api.create.mock.calls[0][1].signal as AbortSignal;
 act(() => useAuthStore.setState({ identity: { ...api.identity, accountIdentifier: other }, sessionVersion: 2 })); view.rerender(view.tree());
 expect(signal.aborted).toBe(true); expect(screen.queryByDisplayValue(item.destinationUrl)).not.toBeInTheDocument();
 await act(async () => finish({ ok: true, identifier: other })); expect(api.push).not.toHaveBeenCalled();
});
it("reuses selected assets even without image read permission", async () => {
 api.path += `/new?duplicateFrom=${id}`; api.principal.mockResolvedValue(snapshot(["advertisement_read", "advertisement_create"]));
 api.create.mockResolvedValue({ ok: true, identifier: other }); mount(); await screen.findByDisplayValue(item.destinationUrl);
 expect(api.images).not.toHaveBeenCalled(); expect(screen.getByRole("button", { name: "下書きを作成" })).toBeEnabled();
 fireEvent.click(screen.getByRole("button", { name: "下書きを作成" }));
 await waitFor(() => expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ imageIdentifier: id, mobileImageIdentifier: other }), expect.anything()));
});

it("shows reused duplicate assets even when they are absent from the image library page", async () => {
 api.path += `/new?duplicateFrom=${id}`; api.images.mockResolvedValueOnce({ images: [], nextCursor: null });
 mount(); await screen.findByDisplayValue(item.destinationUrl);
 expect(screen.getByText("PC 用画像", { selector: "figcaption" })).toBeVisible();
 expect(screen.getByText("モバイル用画像", { selector: "figcaption" })).toBeVisible();
 expect(screen.queryByRole("radio")).not.toBeInTheDocument();
 expect(screen.getByRole("button", { name: "下書きを作成" })).toBeEnabled();
});

it("resets the duplicate preview when its selected image changes", async () => {
 api.path += `/new?duplicateFrom=${id}`; mount(); await screen.findByDisplayValue(item.destinationUrl);
 const preview = screen.getByText("PC 用画像", { selector: "figcaption" }).closest("figure")!;
 await within(preview).findByText("プレビューを取得できませんでした。");
 imageBlob.mockImplementation(() => new Promise(() => {}));
 fireEvent.click(screen.getAllByRole("radio", { name: /^PC 用画像/ })[1]);
 await waitFor(() => expect(within(preview).queryByText("プレビューを取得できませんでした。")).not.toBeInTheDocument());
 expect(within(preview).getByRole("status")).toHaveTextContent(dictionaries.ja.admin.advertisement.images.loading);
});
