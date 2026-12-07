import type { NextRequest } from "next/server";
import { bankAccountsSchema } from "@/gateways/monetization/bankAccounts";
import { forwardBank } from "./support";
export const GET = (request: NextRequest) =>
  forwardBank(request, "", bankAccountsSchema, "GET");
