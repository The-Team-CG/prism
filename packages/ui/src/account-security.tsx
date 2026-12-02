"use client";

import { useEffect, useId, useState } from "react";
import { CheckCircle2, KeyRound, UserRound, XCircle } from "lucide-react";
import type { PrismOwnSignIn } from "@prism/types";
import { Input } from "./components/ui/input";
import { formatPortalDateTime } from "./format-date";
import { FormDialog } from "./overlay";
import { cn } from "./utils";

/** A change the page sends to the API; resolves with the reason when it was refused, null when it went through. */
export type AccountChange<Input> = (input: Input) => Promise<string | null>;

/** Wraps an API call as an AccountChange: null once done (after `then`), otherwise the API's own reason. */
export function accountChange<Input>(call: (input: Input) => Promise<unknown>, then?: () => void | Promise<void>): AccountChange<Input> {
  return async (input) => {
    try {
      await call(input);
      await then?.();
      return null;
    } catch (cause) {
      return cause instanceof Error && cause.message ? cause.message : "That did not go through. Try again.";
    }
  };
}

function Field({ label, type = "text", value, onChange, autoComplete, hint }: { label: string; type?: string; value: string; onChange: (value: string) => void; autoComplete?: string; hint?: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5 text-sm">
      <label htmlFor={id} className="block font-medium text-foreground">{label}</label>
      <Input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} maxLength={200} className="h-11 max-sm:text-base" />
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function useSubmit<Input>(change: AccountChange<Input>, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (input: Input) => {
    setBusy(true);
    setError(null);
    const refused = await change(input);
    setBusy(false);
    if (refused) setError(refused);
    else onDone();
  };
  return { busy, error, run };
}

/** Editing one's own name; the sidebar shows it after the next sign-in, since sessions carry the name. */
export function NameDialog({ open, onOpenChange, name, save, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; name: string; save: AccountChange<{ name: string }>; onSaved?: () => void }) {
  const [value, setValue] = useState(name);
  useEffect(() => { if (open) setValue(name); }, [open, name]);
  const submit = useSubmit(save, () => { onSaved?.(); onOpenChange(false); });
  return (
    <FormDialog icon={UserRound}
      open={open}
      onOpenChange={onOpenChange}
      title="Your name"
      description="How PMCM and your events show you."
      submitLabel="Save"
      busyLabel="Saving…"
      busy={submit.busy}
      error={submit.error}
      canSubmit={value.trim().length >= 2 && value.trim() !== name}
      dirty={value.trim() !== name}
      onSubmit={(event) => { event.preventDefault(); void submit.run({ name: value.trim() }); }}
    >
      <Field label="Your name" value={value} onChange={setValue} autoComplete="name" hint="The menu shows it the next time you sign in." />
    </FormDialog>
  );
}

const MIN_PASSWORD = 12;

/** Why the new password cannot be sent yet, in words; null when it can. */
function passwordProblem(current: string, next: string, repeat: string): string | null {
  if (!current) return "Enter your current password.";
  if (next.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (next === current) return "Choose a password you are not using now.";
  if (next !== repeat) return "The two new passwords do not match.";
  return null;
}

/**
 * Changing the password while signed in. It ends every session, this one included, so the portal signs the person
 * out afterwards and they sign in with the new password.
 */
export function PasswordDialog({ open, onOpenChange, change }: { open: boolean; onOpenChange: (open: boolean) => void; change: AccountChange<{ currentPassword: string; newPassword: string }> }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  useEffect(() => { if (!open) { setCurrent(""); setNext(""); setRepeat(""); } }, [open]);
  const submit = useSubmit(change, () => undefined);
  const problem = passwordProblem(current, next, repeat);
  return (
    <FormDialog icon={KeyRound}
      open={open}
      onOpenChange={onOpenChange}
      title="Change your password"
      description="You'll sign in again everywhere with the new one."
      submitLabel="Change and sign out"
      busyLabel="Changing…"
      busy={submit.busy}
      error={submit.error}
      canSubmit={problem === null}
      dirty={Boolean(current || next || repeat)}
      onSubmit={(event) => { event.preventDefault(); if (!problem) void submit.run({ currentPassword: current, newPassword: next }); }}
    >
      <Field label="Current password" type="password" value={current} onChange={setCurrent} autoComplete="current-password" />
      <Field label="New password" type="password" value={next} onChange={setNext} autoComplete="new-password" hint={`At least ${MIN_PASSWORD} characters.`} />
      <Field label="New password again" type="password" value={repeat} onChange={setRepeat} autoComplete="new-password" />
      {current && next && problem ? <p className="text-sm text-muted-foreground">{problem}</p> : null}
    </FormDialog>
  );
}

/** The person's own latest sign-ins, so they can spot one that was not them. */
export function SignInList({ signIns }: { signIns: PrismOwnSignIn[] }) {
  if (signIns.length === 0) return <p className="text-sm text-muted-foreground">No sign-ins recorded yet.</p>;
  return (
    <ul className="divide-y divide-border text-sm">
      {signIns.map((signIn) => {
        const Icon = signIn.succeeded ? CheckCircle2 : XCircle;
        return (
          <li key={signIn.id} className="flex items-start gap-3 py-2">
            <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", signIn.succeeded ? "text-success" : "text-danger")} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-foreground">{signIn.device}</span>
              <span className={cn("block text-xs", signIn.succeeded ? "text-muted-foreground" : "font-medium text-danger")}>{signIn.succeeded ? "" : "Failed · "}{formatPortalDateTime(signIn.at)}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
