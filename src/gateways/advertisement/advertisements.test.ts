import { describe, expect, it, vi } from "vitest";
import { createAdvertisement, updateAdvertisement, deleteAdvertisement, fetchAdvertisements, fetchAdvertisement, parseAdvertisementForm } from "./advertisements";
const id = "33333333-3333-4333-8333-333333333333";
const mobileImageIdentifier = "44444444-4444-4444-8444-444444444444";
const form = { wikiIdentifier: id, imageIdentifier: id, mobileImageIdentifier, destinationUrl: "https://example.com", cpc: "0.20", budget: "12.34", startsAt: "2026-12-23T00:00", endsAt: "2026-12-24T00:00", autoRenew: true };
const parsed = parseAdvertisementForm(form);
if (!parsed.success) throw parsed.error;
const validPayload = parsed.data;
const item = { advertisementIdentifier: id, wikiIdentifier: id, wikiName: "TWICE", imageIdentifier: id, imageUrl: "https://untrusted.test", mobileImageIdentifier, mobileImageUrl: "https://untrusted.test/mobile", cpc: 20, budget: 1234, startsAt: "2026-12-23T00:00:00Z", endsAt: "2026-12-24T00:00:00Z", status: "unpublished", destinationUrl: "https://example.com", autoRenew: true };
describe("advertisements gateway", () => {
  it("converts exact USD decimals to cents without rounding user input", () => {
    expect(validPayload).toMatchObject({ cpc: 20, budget: 1234, autoRenew: true, imageIdentifier: id, mobileImageIdentifier });
    expect(validPayload.startsAt).toMatch(/T\d{2}:\d{2}:\d{2}Z$/);
    for (const change of [{ cpc: "0.199" }, { cpc: "5.00", budget: "4.99" }, { budget: "1e2" }, { destinationUrl: "javascript:alert(1)" }, { destinationUrl: "not a URL" }, { endsAt: form.startsAt }, { wikiIdentifier: "bad" }, { mobileImageIdentifier: "" }]) expect(parseAdvertisementForm({ ...form, ...change }).success).toBe(false);
  });
  it.each([
    ["2027-01-31T10:15:00Z", "2027-02-28T10:15:00Z", "2027-02-28T10:16:00Z"],
    ["2028-01-31T10:15:00Z", "2028-02-29T10:15:00Z", "2028-03-01T00:00:00Z"],
    ["2026-12-31T10:15:00Z", "2027-01-31T10:15:00Z", "2027-02-01T00:00:00Z"],
  ])("uses the last valid day when starting on %s", (startsAt, limit, beyond) => {
    expect(parseAdvertisementForm({ ...form, startsAt, endsAt: limit }).success).toBe(true);
    const rejected = parseAdvertisementForm({ ...form, startsAt, endsAt: beyond });
    expect(rejected.success).toBe(false);
    if (!rejected.success) expect(rejected.error.issues).toContainEqual(expect.objectContaining({ path: ["endsAt"], message: "periodTooLong" }));
  });
  it("creates using generated schema and only forwards allowed fields", async () => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ advertisementIdentifier: id }));
    const payload = validPayload;
    expect(await createAdvertisement(payload, { fetchAdapter })).toEqual({ ok: true, identifier: id });
    expect(fetchAdapter).toHaveBeenCalledWith("/api/advertisement/advertisements", expect.objectContaining({ method: "POST", credentials: "include", cache: "no-store", body: JSON.stringify(payload) }));
  });
  it("uses cursor pagination, parses detail and rejects malformed responses", async () => {
    const fetchAdapter = vi.fn().mockResolvedValueOnce(Response.json({ advertisements: [item], nextCursor: "a+b" })).mockResolvedValueOnce(Response.json(item)).mockResolvedValueOnce(Response.json({}));
    expect((await fetchAdvertisements({ cursor: "a+b", fetchAdapter })).advertisements[0].status).toBe("unpublished");
    expect(fetchAdapter.mock.calls[0][0]).toContain("cursor=a%2Bb");
    expect(await fetchAdvertisement(id, { fetchAdapter })).toMatchObject({ autoRenew: true, destinationUrl: "https://example.com" });
    await expect(fetchAdvertisements({ fetchAdapter })).rejects.toMatchObject({ status: 502 });
  });
  it.each([401,403,404,422,500])("preserves public HTTP status %i without backend detail", async status => {
    const fetchAdapter = vi.fn().mockResolvedValue(Response.json({ message: "secret", trace: "private" }, { status }));
    expect(await createAdvertisement(validPayload, { fetchAdapter })).toEqual({ ok: false, status });
    await expect(fetchAdvertisement(id, { fetchAdapter })).rejects.toMatchObject({ status, message: "Advertisements unavailable." });
  });
});

it("updates without immutable fields and requires 204 for deletion", async () => {
 const fetchAdapter = vi.fn().mockResolvedValueOnce(Response.json(item)).mockResolvedValueOnce(new Response(null, { status: 204 })).mockResolvedValueOnce(Response.json({}));
 expect(await updateAdvertisement(id, validPayload, { fetchAdapter })).toMatchObject({ ok: true, advertisement: item });
 expect(JSON.parse(fetchAdapter.mock.calls[0][1].body)).not.toHaveProperty("wikiIdentifier");
 expect(await deleteAdvertisement(id, { fetchAdapter })).toEqual({ ok: true });
 expect(await deleteAdvertisement(id, { fetchAdapter })).toEqual({ ok: false, status: 502 });
});

it.each([401,403,404,409,422,500])("retains mutation status %i", async status => {
 const fetchAdapter = vi.fn().mockImplementation(() => Promise.resolve(Response.json({ trace: "private" }, { status })));
 expect(await updateAdvertisement(id, validPayload, { fetchAdapter })).toEqual({ ok: false, status });
 expect(await deleteAdvertisement(id, { fetchAdapter })).toEqual({ ok: false, status });
});

it("keeps distinct backend validation messages for creation and editing", async () => {
 const detail = "予算を見直してください。";
 const errors = { budget: [detail], endsAt: ["終了日時を見直してください。"] };
 const fetchAdapter = vi.fn(() => Promise.resolve(Response.json({ detail, errors }, { status: 422 })));
 const expected = { ok: false, status: 422, messages: [detail, errors.endsAt[0]] };
 expect(await createAdvertisement(validPayload, { fetchAdapter })).toEqual(expected);
 expect(await updateAdvertisement(id, validPayload, { fetchAdapter })).toEqual(expected);
});
