import type { NextRequest } from "next/server";
import { advertisementApiTypes } from "@kpool/types";
import { advertisementDetailSchema } from "@/gateways/advertisement/advertisements";
import { advertisementUnavailable } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardAdvertisement, json, validateSession } from "../../routeSupport";
export async function GET(request: NextRequest, { params }: { params: Promise<{ identifier: string }> }) {
  const rejected = validateSession(request); if (rejected) return rejected;
  const { identifier } = await params;
  if (!advertisementApiTypes.schemas.KPool_Common_Uuid.uuid().safeParse(identifier).success) return json({ message: advertisementUnavailable }, 404);
  return forwardAdvertisement(request, `/advertisements/${identifier}`, advertisementDetailSchema);
}
