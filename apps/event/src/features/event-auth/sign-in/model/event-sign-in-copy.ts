export function signInSubmitLabel(busy: boolean, phase: string) {
  if (busy) return "Checking...";
  if (phase === "password") return "Sign in";
  if (phase === "setup") return "Verify and continue";
  if (phase === "backup-codes") return "Continue to P.R.I.S.M.";
  return "Verify code";
}

/** The page heading and line under it for each step after the password. */
export function twoFactorCopy(phase: string) {
  if (phase === "setup") {
    return {
      title: "Secure your account",
      detail: undefined,
    };
  }
  if (phase === "backup-codes") {
    return {
      title: "Save your backup codes",
      detail: "Use one if you lose your phone. They're shown only once.",
    };
  }
  return {
    title: "Two-step sign-in",
    detail: "Enter the six-digit code from your authenticator app.",
  };
}

export function nextPathFromSearch(search: string | null | undefined) {
  if (!search) return null;
  return new URLSearchParams(search).get("next");
}
