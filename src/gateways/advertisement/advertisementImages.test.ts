import { describe, expect, it, vi } from "vitest";
import { deleteAdvertisementImage, fetchAdvertisementImages, uploadAdvertisementImage, fetchAdvertisementImageBlob, advertisementCropPayload, validateAdvertisementFile } from "./advertisementImages";
import { hasAdvertisementPermission, type AdvertisementPrincipal } from "./advertisementPrincipal";
const id = "11111111-1111-4111-8111-111111111111";
const image = { imageIdentifier: id, imageUrl: "https://evil.test/track", uploadedAt: "2026-12-21T01:00:00Z" };
describe("Advertisement images gateway", () => {
  it("deletes a validated image through the authenticated same-origin BFF", async () => {
    const fetchAdapter = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const signal = new AbortController().signal;
    expect(await deleteAdvertisementImage(id, { signal, fetchAdapter })).toEqual({ ok: true });
    expect(fetchAdapter).toHaveBeenCalledWith(`/api/advertisement/images/${id}`, expect.objectContaining({ method: "DELETE", credentials: "include", cache: "no-store", signal }));
    expect(await deleteAdvertisementImage("../foreign", { fetchAdapter })).toEqual({ ok: false, status: 404 });
    expect(fetchAdapter).toHaveBeenCalledTimes(1);
  });
  it.each([401, 403, 404, 409, 419, 429, 500])("keeps delete status %s without exposing errors", async status => {
    expect(await deleteAdvertisementImage(id, { fetchAdapter: vi.fn().mockResolvedValue(Response.json({ message: "secret" }, { status })) })).toEqual({ ok: false, status });
  });
  it.each([409, 500, 503])("returns the public problem detail as the delete failure message for %s", async status => {
    const detail = "広告で使用中のため削除できません。";
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ detail }, { status }));
    expect(await deleteAdvertisementImage(id, { fetchAdapter })).toEqual({ ok: false, status, message: detail });
  });
  it("rejects unexpected successful delete responses and network failure", async () => {
    expect(await deleteAdvertisementImage(id, { fetchAdapter: vi.fn().mockResolvedValue(Response.json({})) })).toEqual({ ok: false, status: 502 });
    expect(await deleteAdvertisementImage(id, { fetchAdapter: vi.fn().mockRejectedValue(new Error("secret")) })).toEqual({ ok: false, status: 502 });
  });
  it("reads a schema-validated cursor page using same-origin credentials and cancellation", async () => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ images: [image], nextCursor: "next" }));
    const signal = new AbortController().signal;
    expect(await fetchAdvertisementImages({ cursor: "a+b=", signal, fetchAdapter })).toEqual({ images: [image], nextCursor: "next" });
    expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/images?perPage=24&cursor=a%2Bb%3D", expect.objectContaining({ signal, credentials: "include", cache: "no-store" }));
  });
  it("uploads only base64, not account, author, license or source metadata", async () => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json(image, { status: 201 }));
    expect(await uploadAdvertisementImage("aGVsbG8=", { fetchAdapter })).toEqual({ ok: true, image });
    expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/images", expect.objectContaining({ method: "POST", credentials: "include", body: JSON.stringify({ base64EncodedImage: "aGVsbG8=" }) }));
  });
  it.each([401, 403, 419, 422, 429, 500])("retains upload status %s without internal errors", async status => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ message: "SQL secret" }, { status }));
    expect(await uploadAdvertisementImage("YWJj", { fetchAdapter })).toEqual({ ok: false, status });
    await expect(fetchAdvertisementImages({ fetchAdapter })).rejects.toMatchObject({ status });
  });
  it("fails closed on invalid JSON/schema and network errors", async () => {
    for (const response of [Response.json({ images: [{}], nextCursor: null }), new Response("not json")]) {
      await expect(fetchAdvertisementImages({ fetchAdapter: vi.fn().mockResolvedValue(response) })).rejects.toMatchObject({ status: 502 });
    }
    expect(await uploadAdvertisementImage("YWJj", { fetchAdapter: vi.fn().mockRejectedValue(new Error("secret")) })).toEqual({ ok: false, status: 502 });
    expect(await uploadAdvertisementImage("YWJj", { fetchAdapter: vi.fn().mockResolvedValue(Response.json({})) })).toEqual({ ok: false, status: 502 });
  });
  it("fetches private bytes by validated identifier, never the supplied external image URL", async () => {
    const fetchAdapter = vi.fn().mockResolvedValue(new Response("bytes", { headers: { "content-type": "image/webp" } }));
    const blob = await fetchAdvertisementImageBlob(id, new AbortController().signal, fetchAdapter);
    expect(blob?.type).toBe("image/webp");
    expect(fetchAdapter.mock.calls[0][0]).toBe(`/api/advertisement/images/${id}`);
    expect(await fetchAdvertisementImageBlob("../foreign", undefined, fetchAdapter)).toBeNull();
    expect(fetchAdapter).toHaveBeenCalledTimes(1);
    expect(await fetchAdvertisementImageBlob(id, undefined, vi.fn().mockResolvedValue(new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } })))).toBeNull();
  });
  it("validates supported input formats and 5 MiB before cropping", () => {
    expect(validateAdvertisementFile(new File(["x"], "x.png", { type: "image/png" }))).toBe(true);
    expect(validateAdvertisementFile(new File(["x"], "x.svg", { type: "image/svg+xml" }))).toBe(false);
    expect(validateAdvertisementFile(new File([], "empty.png", { type: "image/png" }))).toBe(false);
    const limit = 5 * 1024 * 1024;
    expect(validateAdvertisementFile({ size: limit, type: "image/png" } as File)).toBe(true);
    expect(validateAdvertisementFile({ size: limit + 1, type: "image/png" } as File)).toBe(false);
  });
  it("checks the decoded crop size even when base64 padding is the only length difference", () => {
    const limit = 5 * 1024 * 1024;
    const exact = Buffer.alloc(limit).toString("base64");
    const over = Buffer.alloc(limit + 1).toString("base64");
    expect(advertisementCropPayload(`data:image/png;base64,${exact}`).base64).toBe(exact);
    expect(advertisementCropPayload(`data:image/png;base64,${over}`).error).toBe("cropTooLarge");
    expect(advertisementCropPayload("data:,").error).toBe("invalid");
  });
});
describe("image policies", () => {
  const principal = (statements: unknown[], status = "active") => ({ status, policies: [{ statements }] }) as AdvertisementPrincipal;
  const allow = { effect: "allow", actions: ["image_read"], resourceTypes: ["image"], condition: null };
  it("does not infer image permissions from Owners or group management", () => {
    expect(hasAdvertisementPermission(principal([{ ...allow, actions: ["principal_group_manage"] }]), id, "image_read", "image")).toBe(false);
    expect(hasAdvertisementPermission(principal([allow]), id, "image_read", "image")).toBe(true);
    expect(hasAdvertisementPermission(principal([allow]), id, "image_upload", "image")).toBe(false);
    expect(hasAdvertisementPermission(principal([allow], "suspended"), id, "image_read", "image")).toBe(false);
    expect(hasAdvertisementPermission(principal([allow, { ...allow, effect: "deny" }]), id, "image_read", "image")).toBe(false);
  });
  it("evaluates dedicated delete allow, explicit deny and inactive Principal without role inference", () => {
    const statement = { ...allow, actions: ["image_delete"] };
    expect(hasAdvertisementPermission(principal([statement]), id, "image_delete", "image")).toBe(true);
    expect(hasAdvertisementPermission(principal([allow]), id, "image_delete", "image")).toBe(false);
    expect(hasAdvertisementPermission(principal([statement, { ...statement, effect: "deny" }]), id, "image_delete", "image")).toBe(false);
    expect(hasAdvertisementPermission(principal([statement], "suspended"), id, "image_delete", "image")).toBe(false);
  });
  it.each([
    ["eq", id, true], ["eq", [id], false], ["ne", "foreign", true], ["in", [id], true], ["not_in", [id], false], ["eq", "{accountId}", false],
  ])("evaluates scoped %s %j", (operator, value, expected) => {
    expect(hasAdvertisementPermission(principal([{ ...allow, condition: { clauses: [{ field: "resource:accountId", operator, value }] } }]), id, "image_read", "image")).toBe(expected);
  });
});
