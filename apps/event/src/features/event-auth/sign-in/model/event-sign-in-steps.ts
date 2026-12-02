import type { PrismAuthStepProgress } from "@prism/ui/auth-shell";

export type EventSignInPhase = "password" | "setup" | "verify" | "backup-codes";

export function eventSignInProgress(phase: EventSignInPhase): PrismAuthStepProgress | undefined {
  if (phase === "setup") return { current: 1, total: 2, label: "Connect your authenticator app" };
  if (phase === "backup-codes") return { current: 2, total: 2, label: "Save your backup codes" };
  return undefined;
}
