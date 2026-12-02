import { passwordSchema } from "@prism/types";

export const PASSWORD_RESET_STEPS = [
  { id: "request", label: "Enter your email" },
  { id: "check", label: "Check your email" },
  { id: "set", label: "Set a new password" },
] as const;

export const PASSWORD_RESET_DONE_LABEL = "Password updated";

export type PasswordResetStepId = (typeof PASSWORD_RESET_STEPS)[number]["id"];
export type PasswordResetView = "loading" | PasswordResetStepId | "done";

export function passwordResetProgress(view: Exclude<PasswordResetView, "loading">) {
  const total = PASSWORD_RESET_STEPS.length;
  if (view === "done") return { current: total, total, label: PASSWORD_RESET_DONE_LABEL };
  const index = PASSWORD_RESET_STEPS.findIndex((step) => step.id === view);
  return { current: index + 1, total, label: PASSWORD_RESET_STEPS[index].label };
}

export function passwordResetChecks(password: string, confirmPassword: string) {
  return [
    { id: "length", label: "12 to 128 characters", met: passwordSchema.safeParse(password).success },
    { id: "match", label: "Both passwords match", met: password.length > 0 && password === confirmPassword },
  ];
}

export function passwordResetSentCopy(email: string) {
  return `If an account exists for ${email}, we sent a reset link. It expires in 15 minutes.`;
}
