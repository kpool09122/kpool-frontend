"use client";

import { useMutation } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

// The owning workspace is keyed by account/session. A mutation can outlive
// its observer, so also stop follow-up requests when the workspace goes away.
export function useScopedMutation<TData, TVariables = void>(
  execute: (signal: AbortSignal, variables: TVariables) => PromiseLike<TData>,
  onError?: (error: unknown) => void,
) {
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  const mutation = useMutation({
    retry: false,
    networkMode: "always",
    gcTime: 0,
    mutationFn: async ({ signal, variables }: { signal: AbortSignal; variables: TVariables }) => {
      signal.throwIfAborted();
      return execute(signal, variables);
    },
    onSettled: () => { active.current = null; },
  });

  // isPending updates on render. Lock synchronously for consecutive submissions.
  const runAsync = async (variables: TVariables) => {
    if (active.current) return;
    active.current = new AbortController();
    await mutation.mutateAsync({ signal: active.current.signal, variables }, { onError });
  };

  return {
    runAsync,
    run: (variables: TVariables) => {
      // Event handlers report errors via the observer or its onError callback.
      void runAsync(variables).catch(() => undefined);
    },
    isRunning: () => active.current !== null,
    isPending: mutation.isPending,
    isError: mutation.isError,
    data: mutation.data,
    reset: mutation.reset,
  };
}
