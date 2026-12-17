import { getAccountIdentifierFromIdentity } from "@/gateways/account/accountIdentity";
import { isAccountActive, type AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";

// Backend additionally verifies active direct membership; UI eligibility is not authorization.
export const canUseAdvertisement = (identity: AuthenticatedIdentitySummary) =>
  identity.accountType === "corporation" && isAccountActive(identity)
  && identity.accountPrincipalStatus === "active"
  && Boolean(getAccountIdentifierFromIdentity(identity));
