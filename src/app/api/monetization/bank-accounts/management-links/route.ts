import type { NextRequest } from "next/server";
import { managementLinkSchema } from "@/gateways/monetization/bankAccounts";
import { json, validateSession } from "../../routeSupport";
import { forwardBank } from "../support";
export async function POST(request: NextRequest) {
  const rejected = validateSession(request, true);
  if (rejected) return rejected;
  // There is no caller-selected Account, redirect URL, or bank data in this operation.
  const body = await request.text().catch(() => null);
  return body === ""
    ? forwardBank(request, "/management-links", managementLinkSchema, "POST")
    : json({ message: "Management links do not accept a body." }, 422);
}
