import { activateAccountSchema } from "@prism/types";

export const ACTIVATION_INVALID_COPY =
  "This invitation link has expired or was already used. We can email you a sign-in code instead.";

export const ACTIVATION_MISSING_COPY =
  "It's in PMCM's invitation email. You can also sign in below.";

export type ActivateView = "loading" | "confirm" | "set" | "invalid" | "done";

export function isUsableActivationToken(token: string): boolean {
  return activateAccountSchema.shape.token.safeParse(token).success;
}

export function canSubmitActivationPassword(password: string, confirmPassword: string): boolean {
  return activateAccountSchema.shape.password.safeParse(password).success && password === confirmPassword;
}

export function activateProgress(view: Extract<ActivateView, "confirm" | "set" | "done">) {
  if (view === "done") return { current: 2, total: 2, label: "You're all set" };
  if (view === "set") return { current: 1, total: 2, label: "Set your password" };
  return { current: 1, total: 2, label: "Confirm it's you" };
}
