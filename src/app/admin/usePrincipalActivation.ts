import { useScopedMutation } from "./useScopedMutation";

type ActivationResult = { ok: true } | { ok: false; status: number };

export function usePrincipalActivation(
  activate: () => PromiseLike<ActivationResult>,
  refetch: () => unknown,
) {
  const mutation = useScopedMutation(async signal => {
    const result = await activate();
    if (signal.aborted) return;
    if (!result.ok && result.status !== 409) {
      return result.status === 403 ? "forbidden" : "error";
    }
    await refetch();
  });
  return {
    activate: () => mutation.run(),
    activating: mutation.isPending,
    activationError: mutation.isError ? "error" : mutation.data,
    resetActivation: mutation.reset,
  };
}
