import type { NextRequest } from "next/server";
import { principalSchema } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardAdvertisement } from "../../routeSupport";
export const GET = (request: NextRequest) => forwardAdvertisement(request, "/principal/me", principalSchema);
