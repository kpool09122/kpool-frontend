import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dictionaries } from "@/i18n/dictionaries";
import { useAuthStore } from "@/gateways/auth/authStore";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import { AdvertisementClient } from "./AdvertisementClient";
const id = "11111111-1111-4111-8111-111111111111";
const api = vi.hoisted(() => ({ principal: vi.fn(), activate: vi.fn(), list: vi.fn(), upload: vi.fn(), blob: vi.fn(), refresh: vi.fn(), identity: null as unknown as AuthenticatedIdentitySummary }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/advertisement/images", useSearchParams: () => new URLSearchParams() }));
vi.mock("../AdminProvider", () => ({ useAdmin: () => ({ currentIdentity: api.identity, refreshIdentity: api.refresh, t: dictionaries.ja.admin, locale: "ja" }) }));
vi.mock("@/gateways/advertisement/advertisementPrincipal", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementPrincipal")>(), getAdvertisementPrincipal: api.principal, activateAdvertisement: api.activate }));
vi.mock("@/gateways/advertisement/advertisementImages", async load => ({ ...await load<typeof import("@/gateways/advertisement/advertisementImages")>(), fetchAdvertisementImages: api.list, uploadAdvertisementImage: api.upload, fetchAdvertisementImageBlob: api.blob }));
const t = dictionaries.ja.admin.advertisement.images;
const image = { imageIdentifier: id, imageUrl: "https://evil.test/tracker", uploadedAt: "2026-12-21T00:00:00Z" };
const snapshot = (actions: string[] = ["image_read", "image_upload"]) => ({ status: "available", principal: { principalIdentifier: id, identityIdentifier: id, status: "active", policies: [{ policyIdentifier: id, name: "not-a-role-gate", statements: [{ effect: "allow", actions, resourceTypes: ["image"], condition: null }] }] } });
function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><AdvertisementClient /></QueryClientProvider>);
}
async function choose() {
  fireEvent.click(await screen.findByRole("button", { name: t.upload }));
  const file = new File(["abc"], "banner.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText(t.file), { target: { files: [file] } });
  return file;
}
beforeEach(() => {
  api.identity = { identityIdentifier: id, identityName: "Actor", email: "a@example.test", language: "ja", accountIdentifier: id, accountType: "corporation", accountPrincipalIdentifier: id, account: { status: "active" }, accountPrincipalStatus: "active", accountPolicies: [], siteManagementPolicies: [], siteManagementPrincipalStatus: "active" };
  useAuthStore.setState({ identity: api.identity, status: "authenticated", sessionVersion: 1 });
  api.activate.mockReset().mockResolvedValue({ ok: true });
  api.principal.mockReset().mockResolvedValue(snapshot()); api.list.mockReset().mockResolvedValue({ images: [], nextCursor: null }); api.upload.mockReset().mockResolvedValue({ ok: true, image }); api.blob.mockReset().mockResolvedValue(new Blob(["private"], { type: "image/webp" }));
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn().mockReturnValue("blob:test"), revokeObjectURL: vi.fn() }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("Advertisement image workspace", () => {
  it("loads an empty list, uploads without metadata/cropping and refreshes the authoritative list", async () => {
    renderPage(); await screen.findByText(t.empty); await choose();
    expect(screen.getByRole("img", { name: t.preview })).toHaveAttribute("src", "blob:test");
    expect(screen.queryByLabelText(/ライセンス|著作者|出典|トリミング/)).not.toBeInTheDocument();
    api.list.mockResolvedValue({ images: [image], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: t.submit }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await screen.findByRole("img", { name: t.thumbnail })).toHaveAttribute("src", "blob:test");
    expect(api.upload.mock.calls[0][0]).toBe("YWJj"); expect(api.list).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/2026/)).toBeInTheDocument();
  });
  it("retains file and preview after failure, prevents duplicate submits and allows retry", async () => {
    let finish!: (result: unknown) => void; api.upload.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    renderPage(); const file = await choose();
    const send = screen.getByRole("button", { name: t.submit }); fireEvent.click(send); fireEvent.click(send);
    await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText(t.file)).toBeDisabled(); expect(screen.getByRole("button", { name: t.close })).toBeDisabled();
    await act(async () => finish({ ok: false, status: 500 }));
    expect(await screen.findByText(t.uploadFailed)).toBeInTheDocument();
    expect((screen.getByLabelText(t.file) as HTMLInputElement).files?.[0]).toBe(file);
    fireEvent.click(screen.getByRole("button", { name: t.submit })); await waitFor(() => expect(api.upload).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
  it("rejects invalid files before sending", async () => {
    renderPage(); await choose(); fireEvent.change(screen.getByLabelText(t.file), { target: { files: [new File(["svg"], "x.svg", { type: "image/svg+xml" })] } });
    expect(await screen.findByText(t.invalid)).toBeInTheDocument(); expect(screen.getByRole("button", { name: t.submit })).toBeDisabled(); expect(api.upload).not.toHaveBeenCalled();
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
    await act(async () => finish({ ok: true, image })); expect(api.list).toHaveBeenCalledTimes(reads); expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test"); expect(screen.queryByRole("img")).not.toBeInTheDocument();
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
