import type { NextRequest } from "next/server";
import { createdPrincipalSchema } from "@/gateways/advertisement/advertisementPrincipal";
import { forwardAdvertisement } from "../routeSupport";
export const POST = (request: NextRequest) => forwardAdvertisement(request, "/activation", createdPrincipalSchema, "POST");
