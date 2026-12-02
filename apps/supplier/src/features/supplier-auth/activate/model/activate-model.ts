import { activateAccountSchema } from "@prism/types";
import { passwordsMatch } from "../../new-password/model/new-password-rules";

export const ACTIVATION_INVALID_COPY =
  "This invitation link has expired or was already used. We can email you a sign-in code instead.";

export const ACTIVATION_MISSING_COPY =
  "It's in PMCM's invitation email. You can also sign in below.";

export type ActivateView = "loading" | "confirm" | "set" | "invalid" | "done";

export class ActivationTokenRejectedError extends Error {
  constructor() {
    super(ACTIVATION_INVALID_COPY);
    this.name = "ActivationTokenRejectedError";
  }
}

export function isUsableActivationToken(token: string): boolean {
  return activateAccountSchema.shape.token.safeParse(token).success;
}

export function canSubmitActivation(password: string, confirmPassword: string): boolean {
  return activateAccountSchema.shape.password.safeParse(password).success && passwordsMatch(password, confirmPassword);
}

export function activationProgress(view: "confirm" | "set" | "done") {
  const total = 2;
  if (view === "done") return { current: 2, total, label: "You're all set" };
  if (view === "set") return { current: 1, total, label: "Set your password" };
  return { current: 1, total, label: "Confirm it's you" };
}
