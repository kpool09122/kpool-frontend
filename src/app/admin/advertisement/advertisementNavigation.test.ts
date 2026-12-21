import { describe, expect, it } from "vitest";
import { getAdminNavigation, resolveAdminDestination, resolveAdminSection } from "../adminNavigation";
import { resolveAdminClientPage } from "../[[...slug]]/AdminAppClient";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";

const identity: AuthenticatedIdentitySummary = {
  identityIdentifier: "actor", identityName: "User", email: "u@example.test", language: "ja",
  accountIdentifier: "account", accountType: "corporation", accountPrincipalStatus: "active",
  account: { status: "active" }, accountPolicies: [{ policyIdentifier: "policy", name: "Owner", isSystemPolicy: true, statements: [] }],
  siteManagementPrincipalIdentifier: "site-principal", siteManagementPrincipalStatus: "active", siteManagementPolicies: [{ policyIdentifier: "site", name: "Manager", statements: [{ effect: "allow", actions: ["contact:view"], resourceTypes: ["contact"], condition: null }] }],
};
describe("Advertisement navigation", () => {
  it("registers the client page and active section", () => {
    expect(resolveAdminSection("/admin/advertisement/principal-groups")).toBe("advertisement");
    expect(resolveAdminClientPage("/admin/advertisement/principal-groups")).toBe("advertisement");
    expect(resolveAdminDestination(identity, "/admin/advertisement/principal-groups", { status: "missing" })).toBe("/admin/advertisement/principal-groups");
    expect(resolveAdminSection("/admin/advertisement")).toBe("advertisement");
    expect(resolveAdminClientPage("/admin/advertisement")).toBe("advertisement");
  });
  it("keeps image-only Principals in the sidebar and resolves their image route", () => {
    const principal = { principalIdentifier: "principal", identityIdentifier: "actor", status: "active" as const, policies: [{ policyIdentifier: "image-policy", name: "Administrator", statements: [{ effect: "allow" as const, actions: ["image_read" as const], resourceTypes: ["image" as const], condition: null }] }] };
    expect(getAdminNavigation(identity, { status: "missing" }, { advertisementState: { status: "available", principal } }).some(item => item.section === "advertisement")).toBe(true);
    expect(resolveAdminSection("/admin/advertisement/images")).toBe("advertisement");
    expect(resolveAdminClientPage("/admin/advertisement/images")).toBe("advertisement");
    expect(resolveAdminDestination(identity, "/admin/advertisement/images", { status: "missing" })).toBe("/admin/advertisement/images");
  });
  it("places advertising immediately before account settings and after site management", () => {
    const sections = getAdminNavigation(identity, { status: "missing" }).map(item => item.section);
    expect(sections).toContain("siteManagement");
    expect(sections).toContain("advertisement");
    expect(sections.indexOf("advertisement")).toBe(sections.indexOf("accountSettings") - 1);
    expect(sections.indexOf("advertisement")).toBeGreaterThan(sections.indexOf("siteManagement"));
    expect(resolveAdminDestination(identity, "/admin/advertisement", { status: "missing" })).toBe("/admin/advertisement");
  });
  it.each([
    { accountType: "individual" }, { accountType: null }, { account: { status: "suspended" } },
    { account: { status: "pending" } }, { account: null }, { accountPrincipalStatus: "suspended" as const },
    { accountPrincipalStatus: "forced_stop" as const },
  ])("hides the entry and denies direct routing for %j", change => {
    const actor = { ...identity, ...change };
    expect(getAdminNavigation(actor, { status: "missing" }).some(item => item.section === "advertisement")).toBe(false);
    expect(resolveAdminDestination(actor, "/admin/advertisement", { status: "missing" })).not.toBe("/admin/advertisement");
  });
});
