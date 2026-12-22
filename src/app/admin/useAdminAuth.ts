"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/gateways/auth/authStore";
import { useAdmin } from "./AdminProvider";

export function useAdminAuth() {
  const auth = useAuthStore();
  const { refreshIdentity } = useAdmin();
  useQuery({
    queryKey: ["admin", "initial-identity"],
    enabled: auth.status === "loading" && auth.sessionVersion === 0 && !auth.identity,
    queryFn: async () => {
      await refreshIdentity();
      return null;
    },
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    gcTime: 0,
  });
  return auth;
}
