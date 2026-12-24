import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { useAuthStore } from "@/gateways/auth/authStore";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import { AdvertisementClient } from "./AdvertisementClient";
const id = "11111111-1111-4111-8111-111111111111";
const api = vi.hoisted(() => ({ principal: vi.fn(), activate: vi.fn(), list: vi.fn(), upload: vi.fn(), remove: vi.fn(), blob: vi.fn(), refresh: vi.fn(), identity: null as unknown as AuthenticatedIdentitySummary }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/advertisement/images", useSearchParams: () => new URLSearchParams() }));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, refreshIdentity: api.refresh, t: dictionaries.ja.admin, locale: "ja" }) }));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal, activateAdvertisement: api.activate }));
vi.mock("@/gateways/advertisement/advertisementImages", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementImages")>(), fetchAdvertisementImages: api.list, uploadAdvertisementImage: api.upload, deleteAdvertisementImage: api.remove, fetchAdvertisementImageBlob: api.blob }));
const t = dictionaries.ja.admin.advertisement.images;
const image = { imageIdentifier: id, imageUrl: "https://evil.test/tracker", uploadedAt: "2026-12-21T00:00:00Z" };
const snapshot = (actions: string[] = ["image_read", "image_upload"]) => ({ status: "available", principal: { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [{ policyIdentifier: id, name: "not-a-role-gate", statements: [{ effect: "allow", actions, resourceTypes: ["image"], condition: null }] }] } });
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>);
}
const cropped = "data:image/png;base64,Y3JvcA==";
const banner = () => new File(["abc"], "banner.png", { type: "image/png" });
async function loadCropper() {
  const image = await screen.findByTestId("image-cropper-image");
  Object.defineProperties(image, { naturalWidth: { value: 200 }, naturalHeight: { value: 100 } });
  fireEvent.load(image);
}
async function choose() {
  fireEvent.click(await screen.findByRole("button", { name: t.upload }));
  fireEvent.change(screen.getByLabelText(t.file), { target: { files: [banner()] } });
  await loadCropper();
  fireEvent.click(screen.getByRole("button", { name: t.cropper.confirm }));
}
beforeEach(() => {
  api.identity = { identityIdentifier: id, identityName: "Actor", email: "a@example.test", language: "ja", accountIdentifier: id, accountType: "corporation", accountPrincipalIdentifier: id, account: { status: "active" }, accountPrincipalStatus: "active", accountPolicies: [], siteManagementPolicies: [], siteManagementPrincipalStatus: "active" };
  useAuthStore.setState({ identity: api.identity, status: "authenticated", sessionVersion: 1 });
  api.activate.mockReset().mockResolvedValue({ ok: true }); api.remove.mockReset().mockResolvedValue({ ok: true });
  api.principal.mockReset().mockResolvedValue(snapshot()); api.list.mockReset().mockResolvedValue({ images: [], nextCursor: null }); api.upload.mockReset().mockResolvedValue({ ok: true, image }); api.blob.mockReset().mockResolvedValue(new Blob(["private"], { type: "image/webp" }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(cropped);
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn().mockReturnValue("blob:test"), revokeObjectURL: vi.fn() }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
describe("Advertisement image workspace", () => {
  it("confirms the selected image, cancels without deleting, then deletes and reloads the list", async () => {
    api.principal.mockResolvedValue(snapshot(["image_read", "image_delete"]));
    api.list.mockResolvedValue({ images: [image], nextCursor: null });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "削除" }));
    expect(await within(screen.getByRole("dialog")).findByRole("img", { name: t.thumbnail })).toBeInTheDocument();
    expect(api.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(api.remove).not.toHaveBeenCalled();
    const trigger = screen.getByRole("button", { name: "削除" });
    fireEvent.click(trigger);
    api.list.mockResolvedValue({ images: [], nextCursor: null });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "削除" }));
    await screen.findByText(t.empty);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(api.remove).toHaveBeenCalledWith(id, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(api.list).toHaveBeenCalledTimes(2);
  });
  it("does not mislabel committed deletion when list refresh fails and can retry the list", async () => {
    api.principal.mockResolvedValue(snapshot(["image_read", "image_delete"]));
    api.list.mockResolvedValueOnce({ images: [image], nextCursor: null }).mockRejectedValueOnce({ status: 500 }).mockResolvedValue({ images: [], nextCursor: null });
    renderPage(); fireEvent.click(await screen.findByRole("button", { name: "削除" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "削除" }));
    await screen.findByText(t.loadFailed);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(screen.queryByText(t.deleteFailed)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t.retry }));
    await screen.findByText(t.empty); expect(api.remove).toHaveBeenCalledTimes(1);
  });
  it.each([409, 500])("shows the backend message for %s and allows retrying in the same dialog", async status => {
    api.principal.mockResolvedValue(snapshot(["image_read", "image_delete"]));
    api.list.mockResolvedValueOnce({ images: [image], nextCursor: null }).mockResolvedValue({ images: [], nextCursor: null });
    const message = "広告キャンペーンで使用中の画像です。";
    api.remove.mockResolvedValueOnce({ ok: false, status, message });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t.delete }));
    const dialog = within(screen.getByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: t.delete }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(message);
    fireEvent.click(dialog.getByRole("button", { name: t.delete }));
    await screen.findByText(t.empty);
    expect(api.remove).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it.each([409, 401, 403, 404, 419, 500])("retains the image and reports delete failure %s", async status => {
    api.principal.mockResolvedValue(snapshot(["image_read", "image_delete"]));
    api.list.mockResolvedValue({ images: [image], nextCursor: null }); api.remove.mockResolvedValue({ ok: false, status });
    renderPage(); fireEvent.click(await screen.findByRole("button", { name: "削除" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "削除" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(status === 409 ? "広告や申請で使用されているため、この画像は削除できません。" : [401, 403].includes(status) ? "広告画像を削除する権限がありません。" : "画像を削除できませんでした。再試行してください。");
    fireEvent.click(screen.getByRole("button", { name: "キャンセル" }));
    expect(screen.getByRole("listitem")).toBeInTheDocument(); expect(api.list).toHaveBeenCalledTimes(1);
  });
  it.each([{ actions: ["image_read"] }, { actions: ["image_read", "image_upload"] }, { actions: ["image_read", "principal_group_manage"] }])("hides deletion without image_delete: %j", async ({ actions }) => {
    api.principal.mockResolvedValue(snapshot(actions)); api.list.mockResolvedValue({ images: [image], nextCursor: null });
    renderPage(); await screen.findByRole("listitem"); expect(screen.queryByRole("button", { name: "削除" })).not.toBeInTheDocument();
  });
  it.each(["account", "actor", "delegation", "session"].flatMap(field => [{ field, ok: true }, { field, ok: false }]))("aborts deletion and ignores late results after %j changes", async ({ field, ok }) => {
    let finish!: (result: unknown) => void;
    api.principal.mockResolvedValue(snapshot(["image_read", "image_delete"])); api.list.mockResolvedValueOnce({ images: [image], nextCursor: null }).mockResolvedValue({ images: [], nextCursor: null });
    api.remove.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    renderPage(); fireEvent.click(await screen.findByRole("button", { name: "削除" }));
    const button = within(screen.getByRole("dialog")).getByRole("button", { name: "削除" });
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(api.remove).toHaveBeenCalledTimes(1); expect(screen.getByRole("button", { name: "キャンセル" })).toBeDisabled();
    const signal = api.remove.mock.calls[0][1].signal as AbortSignal;
    api.identity = { ...api.identity, ...(field === "account" ? { accountIdentifier: "other" } : field === "actor" ? { identityIdentifier: "other" } : field === "delegation" ? { delegationIdentifier: "other" } : {}) };
    act(() => useAuthStore.setState({ identity: api.identity, sessionVersion: field === "session" ? 2 : 1 }));
    await screen.findByText(t.empty); const reads = api.list.mock.calls.length;
    expect(signal.aborted).toBe(true);
    await act(async () => finish(ok ? { ok: true } : { ok: false, status: 409 }));
    expect(api.list).toHaveBeenCalledTimes(reads); expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
  it("loads an empty list, uploads only the confirmed crop and refreshes the authoritative list", async () => {
    renderPage(); await screen.findByText(t.empty); await choose();
    expect(screen.getByRole("img", { name: t.preview })).toHaveAttribute("src", cropped);
    expect(screen.queryByLabelText(/ライセンス|著作者|出典/)).not.toBeInTheDocument();
    api.list.mockResolvedValue({ images: [image], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: t.submit }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("img", { name: t.thumbnail })).toHaveAttribute("src", "blob:test");
    expect(api.upload.mock.calls[0][0]).toBe("Y3JvcA=="); expect(api.list).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/2026/)).toBeInTheDocument();
  });
  it("retains the crop after failure, prevents duplicate submits and allows retry", async () => {
    let finish!: (result: unknown) => void; api.upload.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    renderPage(); await choose();
    const send = screen.getByRole("button", { name: t.submit }); fireEvent.click(send); fireEvent.click(send);
    await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: t.removeSelectedFile })).toBeDisabled(); expect(screen.getByRole("button", { name: t.close })).toBeDisabled();
    await act(async () => finish({ ok: false, status: 500 }));
    expect(await screen.findByText(t.uploadFailed)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: t.preview })).toHaveAttribute("src", cropped);
    fireEvent.click(screen.getByRole("button", { name: t.submit })); await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("clears the previous upload failure when the selected image is removed", async () => {
    api.upload.mockResolvedValueOnce({ ok: false, status: 422 });
    renderPage();
    await choose();
    fireEvent.click(screen.getByRole("button", { name: t.submit }));
    expect(await screen.findByRole("alert")).toHaveTextContent(t.invalidImage);
    fireEvent.click(screen.getByRole("button", { name: t.removeSelectedFile }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(t.chooseOrDrop)).toBeVisible();
  });
  it("rejects invalid files before sending", async () => {
    renderPage(); fireEvent.click(await screen.findByRole("button", { name: t.upload })); fireEvent.change(screen.getByLabelText(t.file), { target: { files: [new File(["svg"], "x.svg", { type: "image/svg+xml" })] } });
    expect(await screen.findByText(t.invalid)).toBeInTheDocument(); expect(screen.getByRole("button", { name: t.submit })).toBeDisabled(); expect(api.upload).not.toHaveBeenCalled();
  });
  it("supports drop, crop cancellation, reselection and clearing the preview", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t.upload }));
    const drop = () => fireEvent.drop(screen.getByText(t.chooseOrDrop), { dataTransfer: { files: [banner()] } });
    drop();
    await loadCropper();
    expect(screen.getByRole("button", { name: t.submit })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: t.cropper.cancel }));
    drop();
    await loadCropper();
    fireEvent.click(screen.getByRole("button", { name: t.cropper.confirm }));
    fireEvent.click(screen.getByRole("button", { name: t.removeSelectedFile }));
    expect(screen.getByText(t.chooseOrDrop)).toBeVisible();
    expect(screen.getByRole("button", { name: t.submit })).toBeDisabled();
    expect(api.upload).not.toHaveBeenCalled();
  });
  it("keeps the cropper open if the result exceeds 5 MiB and accepts a smaller crop", async () => {
    vi.mocked(HTMLCanvasElement.prototype.toDataURL).mockReturnValueOnce(
      `data:image/png;base64,${Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64")}`,
    );
    renderPage();
    await choose();
    expect(screen.getByRole("alert")).toHaveTextContent(t.cropTooLarge);
    expect(screen.getByRole("button", { name: t.submit })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: t.cropper.confirm }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: t.submit })).toBeEnabled();
    expect(api.upload).not.toHaveBeenCalled();
  });
  it.each([401,403,422,500])("shows safe upload error %s and preserves selection", async status => {
    api.upload.mockResolvedValue({ ok: false, status }); renderPage(); await choose(); fireEvent.click(screen.getByRole("button", { name: t.submit }));
    expect(await screen.findByText([401,403].includes(status) ? t.forbidden : status === 422 ? t.invalidImage : t.uploadFailed)).toBeInTheDocument(); expect(screen.getByRole("img", { name: t.preview })).toBeInTheDocument();
  });
  it.each([{ actions: [] }, { actions: ["principal_group_manage"] }, { actions: ["image_upload"] }])("starts no image request on denied direct URL: %j", async ({ actions }) => {
    api.principal.mockResolvedValue(snapshot(actions)); renderPage(); await screen.findByText(t.forbidden);
    expect(screen.queryByRole("tab", { name: t.tab })).not.toBeInTheDocument(); expect(api.list).not.toHaveBeenCalled(); expect(api.blob).not.toHaveBeenCalled(); expect(api.upload).not.toHaveBeenCalled();
  });
  it("allows image read independently of upload", async () => {
    api.principal.mockResolvedValue(snapshot(["image_read"])); renderPage(); await screen.findByText(t.empty);
    expect(screen.getByRole("tab", { name: t.tab })).toHaveAttribute("aria-selected", "true"); expect(screen.queryByRole("button", { name: t.upload })).not.toBeInTheDocument();
  });
  it("distinguishes load failure and loading from empty and retries", async () => {
    let finish!: (result: unknown) => void; api.list.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); renderPage(); await screen.findByText(t.loading); expect(screen.queryByText(t.empty)).not.toBeInTheDocument();
    await act(async () => finish({ images: [], nextCursor: null })); await screen.findByText(t.empty);
    cleanup(); api.list.mockRejectedValueOnce({ status: 500 }).mockResolvedValue({ images: [], nextCursor: null }); renderPage(); await screen.findByText(t.loadFailed); fireEvent.click(screen.getByRole("button", { name: t.retry })); await screen.findByText(t.empty);
  });
  it("loads subsequent cursor pages and retains the first page", async () => {
    api.list.mockResolvedValueOnce({ images: [image], nextCursor: "next" }).mockResolvedValue({ images: [{ ...image, imageIdentifier: "22222222-2222-4222-8222-222222222222" }], nextCursor: null }); renderPage();
    fireEvent.click(await screen.findByRole("button", { name: t.more })); await waitFor(() => expect(screen.getAllByRole("img", { name: t.thumbnail })).toHaveLength(2)); expect(api.list.mock.calls[1][0].cursor).toBe("next"); expect(screen.queryByRole("button", { name: t.more })).not.toBeInTheDocument();
  });
  it.each(["account", "actor", "delegation", "session"])("clears preview/dialog and ignores late upload after %s switch", async field => {
    let finish!: (result: unknown) => void; api.upload.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); renderPage(); await choose(); fireEvent.click(screen.getByRole("button", { name: t.submit })); await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
    api.identity = { ...api.identity, ...(field === "account" ? { accountIdentifier: "other" } : field === "actor" ? { identityIdentifier: "other" } : field === "delegation" ? { delegationIdentifier: "other" } : {}) };
    act(() => useAuthStore.setState({ identity: api.identity, sessionVersion: field === "session" ? 2 : 1 })); await screen.findByText(t.empty); const reads = api.list.mock.calls.length;
    expect(api.upload.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => finish({ ok: true, image })); expect(api.list).toHaveBeenCalledTimes(reads); expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("ignores late list and bytes after switching account", async () => {
    let finish!: (result: unknown) => void;
    api.list.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValue({ images: [], nextCursor: null }); renderPage(); await screen.findByText(t.loading);
    api.identity = { ...api.identity, accountIdentifier: "other" }; act(() => useAuthStore.setState({ identity: api.identity })); await screen.findByText(t.empty);
    await act(async () => finish({ images: [image], nextCursor: null })); expect(screen.queryByRole("img")).not.toBeInTheDocument(); expect(api.blob).not.toHaveBeenCalled();
  });
  it("discards a late thumbnail blob and cancels its request after account switch", async () => {
    let finish!: (result: unknown) => void;
    api.blob.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); api.list.mockResolvedValueOnce({ images: [image], nextCursor: null }).mockResolvedValue({ images: [], nextCursor: null });
    renderPage(); await waitFor(() => expect(api.blob).toHaveBeenCalledTimes(1));
    const signal = api.blob.mock.calls[0][1] as AbortSignal;
    api.identity = { ...api.identity, accountIdentifier: "other" }; act(() => useAuthStore.setState({ identity: api.identity })); await screen.findByText(t.empty);
    expect(signal.aborted).toBe(true); await act(async () => finish(new Blob(["private"], { type: "image/webp" })));
    expect(URL.createObjectURL).not.toHaveBeenCalled(); expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
  it("uses a refetched image policy after explicit activation", async () => {
    api.principal.mockResolvedValueOnce({ status: "missing" }).mockResolvedValue(snapshot(["image_read", "image_upload"])); renderPage();
    fireEvent.click(await screen.findByRole("button", { name: dictionaries.ja.admin.advertisement.activate }));
    await screen.findByText(t.empty); expect(api.list).toHaveBeenCalledTimes(1); expect(api.principal).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: t.upload })).toBeInTheDocument();
    expect(within(screen.getByRole("tablist")).getByRole("tab", { name: t.tab })).toBeInTheDocument();
  });
});
