import type { NextRequest } from "next/server";
import type { z } from "zod";
import {
  getMonetizationApiBaseUrl,
  monetizationUnavailable,
} from "@/gateways/monetization/monetizationPrincipal";
import { readApiErrorBody } from "@/gateways/support/apiError";
import { forwardedHeaders, json, validateSession } from "../routeSupport";
export async function forwardBank(
  request: NextRequest,
  path: string,
  schema: z.ZodType,
  method: "GET" | "POST",
  body?: unknown,
) {
  const rejected = validateSession(request, method !== "GET");
  if (rejected) return rejected;
  const base = getMonetizationApiBaseUrl();
  if (!base) return json({ message: monetizationUnavailable }, 503);
  try {
    const upstream = await fetch(`${base}/bank-accounts${path}`, {
      method,
      headers: {
        ...forwardedHeaders(request),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      cache: "no-store",
      redirect: "manual",
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await readApiErrorBody(upstream);
    const parsed = schema.safeParse(payload);
    const stepUp =
      upstream.status === 401 &&
      payload &&
      typeof payload === "object" &&
      "code" in payload &&
      payload.code === "recent_authentication_required";
    const response = !upstream.ok
      ? json(
          {
            message: monetizationUnavailable,
            ...(stepUp ? { code: "recent_authentication_required" } : {}),
          },
          upstream.status >= 400 ? upstream.status : 502,
        )
      : parsed.success
        ? json(parsed.data, upstream.status)
        : json({ message: monetizationUnavailable }, 502);
    for (const cookie of upstream.headers.getSetCookie())
      response.headers.append("Set-Cookie", cookie);
    return response;
  } catch {
    return json({ message: monetizationUnavailable }, 502);
  }
}
