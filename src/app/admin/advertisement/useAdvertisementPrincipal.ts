"use client";
import { useQuery } from "@tanstack/react-query";
import type { AuthenticatedIdentitySummary } from "@/gateways/identity/identityApi";
import { canUseAdvertisement } from "@/gateways/advertisement/advertisementEligibility";
import { getAdvertisementPrincipal } from "@/gateways/advertisement/advertisementPrincipal";
import { getAdminAccountScope } from "../accountScope";

export function useAdvertisementPrincipal(identity: AuthenticatedIdentitySummary, sessionVersion: number) {
  return useQuery({
    queryKey: ["admin", "advertisement", "principal", getAdminAccountScope(identity), sessionVersion],
    queryFn: ({ signal }) => getAdvertisementPrincipal({ signal }),
    enabled: canUseAdvertisement(identity), retry: false, staleTime: Infinity,
    refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
}
