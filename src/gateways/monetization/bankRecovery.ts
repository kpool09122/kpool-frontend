import { z } from "zod";
const key = "kpool:bank-account-recovery";
const schema = z.object({
  scope: z.string(),
  operation: z.enum(["onboarding", "management"]),
  expires: z.number(),
});
export type BankOperation = z.infer<typeof schema>["operation"];
export function saveBankRecovery(scope: string, operation: BankOperation) {
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({ scope, operation, expires: Date.now() + 600000 }),
    );
    return true;
  } catch {
    return false;
  }
}
export function readBankRecovery(scope: string) {
  try {
    const result = schema.safeParse(
      JSON.parse(sessionStorage.getItem(key) ?? "null"),
    );
    if (
      result.success &&
      result.data.scope === scope &&
      result.data.expires > Date.now()
    )
      return result.data.operation;
    sessionStorage.removeItem(key);
    return null;
  } catch {
    return null;
  }
}
export function clearBankRecovery() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Optional non-secret recovery storage. */
  }
}
