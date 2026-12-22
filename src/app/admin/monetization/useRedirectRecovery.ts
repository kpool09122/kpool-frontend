import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

// Read sessionStorage only after hydration. Once the user acts, even a
// deliberate cancellation (null) takes precedence over the redirect intent.
export function useRedirectRecovery<T>(
  kind: "bank" | "card",
  scope: string,
  read: (scope: string) => T | null,
) {
  const [current, setPending] = useState<T | null>();
  const { data } = useQuery({
    queryKey: ["monetization", "redirect", kind, scope],
    queryFn: () => read(scope),
    enabled: current === undefined,
    staleTime: Infinity,
    gcTime: 0,
    networkMode: "always",
  });
  return {
    pending: current === undefined ? data ?? null : current,
    restored: current === undefined && data != null,
    setPending,
  };
}
