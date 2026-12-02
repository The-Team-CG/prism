import type { PrismAuthStepProgress } from "@prism/ui/auth-shell";

export type EventSignInPhase = "password" | "setup" | "verify" | "backup-codes";

/**
 * Securing a new PMCM account takes two steps after the password: connect an authenticator app, then save the backup
 * codes. A normal sign-in has no steps to show.
 */
export function eventSignInProgress(phase: EventSignInPhase): PrismAuthStepProgress | undefined {
  if (phase === "setup") return { current: 1, total: 2, label: "Connect your authenticator app" };
  if (phase === "backup-codes") return { current: 2, total: 2, label: "Save your backup codes" };
  return undefined;
}
