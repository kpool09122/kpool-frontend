import type { NextRequest } from "next/server";
import {
  prepareCardRequestSchema,
  prepareCardSchema,
} from "@/gateways/monetization/paymentCards";
import { json, validateSession } from "../../routeSupport";
import { forwardCard } from "../support";

export async function POST(request: NextRequest) {
  const rejected = validateSession(request, true);
  if (rejected) return rejected;
  const payload = await request.json().catch(() => null);
  const parsed = prepareCardRequestSchema.safeParse(payload);
  return parsed.success
    ? forwardCard(request, "/setup-intents", prepareCardSchema, "POST", parsed.data)
    : json({ message: "Invalid card preparation reference." }, 422);
}
