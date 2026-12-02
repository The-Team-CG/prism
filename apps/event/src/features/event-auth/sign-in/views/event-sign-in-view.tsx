"use client";

import { portalHref } from "@prism/ui/portal-path";
import { PrismAuthShell, prismAuthSubmitClassName } from "@prism/ui/auth-shell";
import { PrismAuthEmailField, PrismAuthError, PrismAuthHelp, PrismAuthPasswordField } from "@prism/ui/auth-form";
import { FormEvent, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@prism/ui/components/button";
import { Field } from "@prism/ui/components/field";
import { Label } from "@prism/ui/components/label";
import { Input } from "@prism/ui/components/input";
import { EVENT_PORTAL_STATEMENT } from "../model/event-portal-copy";
import { signInSubmitLabel, twoFactorCopy } from "../model/event-sign-in-copy";
import { eventSignInProgress } from "../model/event-sign-in-steps";
import { pmcmSupportContactFromEnvironment, portalUrlsFromEnvironment } from "@/lib/portal-urls";
import { portalUrlFor } from "@prism/types";
import { useEventSignInViewModel } from "../view-models/use-event-sign-in-view-model";
import { AuthenticatorCodeInput } from "@prism/ui/authenticator-code-input";
import { AuthenticatorSetupKey, BackupCodesSheet } from "@prism/ui/authenticator-setup";

function AuthenticatorQrCode({ otpauthUri }: { otpauthUri: string }) {
  return (
    <div className="flex flex-col items-start gap-3">
      <div role="img" aria-label="QR code for your authenticator app" className="rounded-md bg-white p-2">
        <QRCodeSVG value={otpauthUri} size={168} />
      </div>
      <a href={otpauthUri} className="text-sm text-primary transition-colors hover:text-primary/80">
        Open in authenticator app
      </a>
    </div>
  );
}

type SignInVm = ReturnType<typeof useEventSignInViewModel>;

function PasswordFields({ vm, active }: { vm: SignInVm; active: boolean }) {
  const errorId = vm.error ? "event-sign-in-error" : undefined;
  return (
    <div hidden={!active} className="flex flex-col gap-5">
      <PrismAuthEmailField value={vm.email} onChange={vm.setEmail} required={active} errorId={errorId} />
      <PrismAuthPasswordField
        value={vm.password}
        onChange={vm.setPassword}
        shown={vm.showPassword}
        onToggleShown={() => vm.setShowPassword(!vm.showPassword)}
        forgotHref={portalHref("/password-reset")}
        required={active}
        errorId={errorId}
      />
    </div>
  );
}

function DevelopmentAuthenticatorQr({ vm }: { vm: SignInVm }) {
  if (process.env.NODE_ENV !== "development" || vm.phase !== "verify") return null;

  return (
    <div className="flex flex-col items-start gap-3">
      <Button type="button" variant="outline" onClick={() => void vm.toggleDevelopmentQr()} disabled={vm.busy} aria-expanded={Boolean(vm.otpauthUri)} aria-controls="development-authenticator-qr">
        {vm.otpauthUri ? "Hide authenticator QR" : "Show authenticator QR"}
      </Button>
      {vm.otpauthUri ? (
        <div id="development-authenticator-qr" className="rounded-lg bg-muted p-4">
          <AuthenticatorQrCode otpauthUri={vm.otpauthUri} />
        </div>
      ) : null}
    </div>
  );
}

function CodeField({ vm }: { vm: SignInVm }) {
  if (vm.usingBackupCode) {
    return (
      <Field>
        <Label htmlFor="backup-code">Backup code</Label>
        <Input
          id="backup-code"
          autoComplete="one-time-code"
          autoCapitalize="none"
          spellCheck={false}
          value={vm.code}
          onChange={(event) => vm.setCode(event.target.value)}
          placeholder="k7p2-9xqm"
          aria-invalid={vm.error ? true : undefined}
          aria-describedby={vm.error ? "event-sign-in-error" : undefined}
          className="h-11 rounded-lg bg-card font-mono text-base"
        />
      </Field>
    );
  }
  return (
    <Field>
      <Label htmlFor="two-factor-code" className="sr-only">Authenticator code</Label>
      <AuthenticatorCodeInput value={vm.code} onChange={vm.setCode} disabled={vm.busy} invalid={Boolean(vm.error)} errorId="event-sign-in-error" />
    </Field>
  );
}

/** First sign-in of a PMCM account: add P.R.I.S.M. to an authenticator app, then enter the code it shows. */
function ConnectAuthenticator({ vm }: { vm: SignInVm }) {
  return (
    <div className="flex flex-col gap-6">
      {vm.setupSecret && vm.otpauthUri ? <AuthenticatorSetupKey secret={vm.setupSecret} otpauthUri={vm.otpauthUri} /> : null}
      <div className="flex flex-col gap-3 border-t border-border pt-6">
        <p className="text-sm font-medium text-foreground">Code from the app</p>
        <CodeField vm={vm} />
      </div>
    </div>
  );
}

/** A returning sign-in: the code from the app, or a backup code. */
function VerifyCode({ vm }: { vm: SignInVm }) {
  return (
    <div className="flex flex-col gap-5">
      <DevelopmentAuthenticatorQr vm={vm} />
      <CodeField vm={vm} />
      <label className="flex items-center gap-2 text-sm text-foreground">
        <input type="checkbox" checked={vm.trustDevice} onChange={(event) => vm.setTrustDevice(event.target.checked)} className="size-4 accent-primary" />
        Trust this device for 30 days
      </label>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <button type="button" onClick={vm.toggleBackupCode} className="font-medium text-foreground hover:text-primary">
          {vm.usingBackupCode ? "Use the authenticator app" : "Use a backup code"}
        </button>
        <span className="text-muted-foreground">Lost your phone and codes? Ask a PMCM admin.</span>
      </div>
    </div>
  );
}

/** The other ways in, and how to reach PMCM, behind "Trouble signing in?". */
function SignInHelp() {
  return (
    <PrismAuthHelp
      contact={pmcmSupportContactFromEnvironment()}
      topic="PMCM team access"
      links={[{ href: `${portalUrlFor("client", portalUrlsFromEnvironment())}/start`, label: "I'm a client or a supplier" }]}
    />
  );
}

/** Submit waits for a full code, or after setup for the backup codes to be kept. */
function isSubmitBlocked(vm: SignInVm, codesKept: boolean): boolean {
  if (vm.phase === "backup-codes") return !codesKept;
  if (vm.phase === "password") return false;
  return vm.usingBackupCode ? vm.code.trim().length < 8 : vm.code.length !== 6;
}

function signInHeading(phase: SignInVm["phase"]) {
  if (phase === "password") return { title: "Sign in", description: "For the PMCM team and event coordinators." };
  const copy = twoFactorCopy(phase);
  return { title: copy.title, description: copy.detail };
}

export function EventSignInView() {
  const vm = useEventSignInViewModel();
  // Going on after setup waits until the backup codes were downloaded, copied or printed.
  const [codesKept, setCodesKept] = useState(false);
  const passwordPhase = vm.phase === "password";
  const heading = signInHeading(vm.phase);
  const blocked = isSubmitBlocked(vm, codesKept);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void vm.submit();
  }

  return (
    <PrismAuthShell
      portal="event"
      portalName="Event command"
      statement={EVENT_PORTAL_STATEMENT}
      homeHref={portalHref("/")}
      steps={eventSignInProgress(vm.phase)}
      title={heading.title}
      description={heading.description}
      footer={passwordPhase || vm.phase === "verify" ? <SignInHelp /> : undefined}
    >
      <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate={!passwordPhase}>
        <PasswordFields vm={vm} active={passwordPhase} />

        {vm.phase === "setup" ? <ConnectAuthenticator vm={vm} /> : null}
        {vm.phase === "verify" ? <VerifyCode vm={vm} /> : null}
        {vm.phase === "backup-codes" && vm.backupCodes ? <BackupCodesSheet codes={vm.backupCodes} onKept={() => setCodesKept(true)} /> : null}

        <PrismAuthError id="event-sign-in-error" message={vm.error} />

        <Button type="submit" disabled={vm.busy || blocked} className={prismAuthSubmitClassName("event")}>
          {signInSubmitLabel(vm.busy, vm.phase)}
        </Button>
      </form>
    </PrismAuthShell>
  );
}
