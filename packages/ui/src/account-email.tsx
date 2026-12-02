"use client";

import { Mail } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import type { PrismPendingEmailChange } from "@prism/types";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import type { AccountChange } from "./account-security";
import { formatPortalDateTime } from "./format-date";
import { FormDialog } from "./overlay";

/** Changing the sign-in email from the account page; each portal wires its own API calls. */
export type AccountEmailActions = {
  /** Sends a link to the new address; null once sent, otherwise the API's reason. */
  request: AccountChange<{ newEmail: string; password: string }>;
  /** Withdraws the change still waiting for its link. */
  cancel: AccountChange<void>;
};

/** "ana@ayala.test · changing to ana@new.test", so the row says a change is waiting without opening it. */
export function emailValue(email: string, pending: PrismPendingEmailChange | null | undefined) {
  return pending ? `${email} · changing to ${pending.email}` : email;
}

function Field({ label, type, value, onChange, autoComplete }: { label: string; type: string; value: string; onChange: (value: string) => void; autoComplete: string }) {
  const id = useId();
  return (
    <div className="space-y-1.5 text-sm">
      <label htmlFor={id} className="block font-medium text-foreground">{label}</label>
      <Input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} autoComplete={autoComplete} maxLength={254} className="h-11 max-sm:text-base" />
    </div>
  );
}

/**
 * Changing the sign-in email, as one Form: who you sign in as, the change waiting for its link (send again or
 * withdraw it), or the new address and your password to start one.
 */
export function EmailDialog({ open, onOpenChange, email, pending, actions, onDone }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  pending: PrismPendingEmailChange | null;
  actions: AccountEmailActions;
  onDone: (note: string) => void;
}) {
  const [replacing, setReplacing] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (open) return;
    setReplacing(false);
    setNewEmail("");
    setPassword("");
    setProblem(null);
  }, [open]);

  if (pending && !replacing) {
    const withdraw = async () => {
      setBusy(true);
      const refused = await actions.cancel(undefined);
      setBusy(false);
      if (refused) return setProblem(refused);
      onDone(`Email change withdrawn. You keep signing in with ${email}.`);
    };
    return (
      <FormDialog icon={Mail}
        open={open}
        onOpenChange={onOpenChange}
        title="Sign-in email"
        description={`Changing to ${pending.email}`}
        submitLabel="Send again"
        busy={busy}
        error={problem}
        secondaryAction={<Button type="button" variant="outline" disabled={busy} onClick={() => void withdraw()} className="max-sm:h-12 max-sm:w-full">{busy ? "Withdrawing…" : "Withdraw"}</Button>}
        onSubmit={(event) => { event.preventDefault(); setReplacing(true); }}
      >
        <p className="text-sm text-foreground">
          Open the link we sent to <span className="font-semibold break-all">{pending.email}</span> to switch; until then you sign in with {email}.
          It works until {formatPortalDateTime(pending.expiresAt)}.
        </p>
        <p className="text-sm text-muted-foreground">Not there? Check spam, or send it again.</p>
      </FormDialog>
    );
  }

  const same = newEmail.trim().toLowerCase() === email.toLowerCase();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const refused = await actions.request({ newEmail: newEmail.trim(), password });
    setBusy(false);
    if (refused) return setProblem(refused);
    onDone(`We sent a link to ${newEmail.trim()}. Your email changes when you open it.`);
  };
  return (
    <FormDialog icon={Mail}
      open={open}
      onOpenChange={onOpenChange}
      title="Sign-in email"
      description="We'll email a link to the new address; it changes when you open it."
      submitLabel="Send confirmation link"
      busyLabel="Sending…"
      busy={busy}
      canSubmit={Boolean(newEmail.trim() && password && !same)}
      error={problem}
      dirty={Boolean(newEmail.trim() || password)}
      onSubmit={(event) => void submit(event)}
    >
      <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} autoComplete="email" />
      <Field label="Your password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
      {same ? <p className="text-sm text-muted-foreground">That is already your sign-in email.</p> : null}
    </FormDialog>
  );
}
