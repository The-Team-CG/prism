"use client";

import { useEffect, useRef, useState } from "react";
import type { PrismEmailChangeConfirmed } from "@prism/types";
import { Button } from "./components/ui/button";
import { errorText } from "./error-text";

export type EmailConfirmationState =
  | { status: "checking" }
  | { status: "done"; email: string }
  | { status: "failed"; message: string };

const MISSING_TOKEN = "This link is incomplete. Open the link from the email again, or ask for a new one from your account page.";
const DEAD_LINK = "This link has expired or was already used. Ask for a new one from your account page.";

export function emailConfirmationProblem(cause: unknown): string {
  const message = errorText(cause, "");
  if (!message || /request failed|^\d{3}$|bad request|not found/i.test(message)) return DEAD_LINK;
  return message;
}

export function useEmailConfirmation(confirm: (token: string) => Promise<PrismEmailChangeConfirmed>, onConfirmed?: () => void) {
  const [state, setState] = useState<EmailConfirmationState>({ status: "checking" });
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setState({ status: "failed", message: MISSING_TOKEN });
      return;
    }
    confirm(token).then(
      (result) => {
        onConfirmed?.();
        setState({ status: "done", email: result.email });
      },
      (cause: unknown) => setState({ status: "failed", message: emailConfirmationProblem(cause) }),
    );
  }, [confirm, onConfirmed]);
  return state;
}

export function EmailConfirmationResult({ state, signInHref, submitClassName }: { state: EmailConfirmationState; signInHref: string; submitClassName?: string }) {
  if (state.status === "checking") return <p role="status" className="text-sm text-muted-foreground">Confirming your new email…</p>;
  if (state.status === "failed") {
    return (
      <div className="flex flex-col gap-4">
        <p role="alert" className="text-sm leading-6 text-destructive">{state.message}</p>
        <Button asChild variant="outline"><a href={signInHref}>Go to sign in</a></Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className="text-sm text-foreground">
        Your sign-in email is now <span className="font-semibold break-all">{state.email}</span>. You were signed out everywhere, so sign in again with it.
      </p>
      <Button asChild className={submitClassName}><a href={signInHref}>Sign in</a></Button>
    </div>
  );
}

export function emailConfirmationTitle(state: EmailConfirmationState) {
  if (state.status === "done") return "Email changed";
  if (state.status === "failed") return "This link did not work";
  return "Confirming your email";
}
