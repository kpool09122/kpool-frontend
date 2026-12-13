import type { NextRequest } from "next/server";
import {
  onboardingRequestSchema,
  onboardingLinkSchema,
} from "@/gateways/monetization/bankAccounts";
import { json, validateSession } from "../../routeSupport";
import { forwardBank } from "../support";
export async function POST(request: NextRequest) {
  const rejected = validateSession(request, true);
  if (rejected) return rejected;
  const parsed = onboardingRequestSchema.safeParse(
    await request.json().catch(() => null),
  );
  return parsed.success
    ? forwardBank(
        request,
        "/onboarding-links",
        onboardingLinkSchema,
        "POST",
        parsed.data,
      )
    : json({ message: "Invalid onboarding input." }, 422);
}
