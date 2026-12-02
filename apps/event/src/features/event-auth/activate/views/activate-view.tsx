"use client";

import { PrismAccountHelp } from "@prism/ui/account-help";
import { pmcmSupportContactFromEnvironment } from "@/lib/portal-urls";
import { FormEvent } from "react";
import { PrismAuthShell, prismAuthSubmitClassName } from "@prism/ui/auth-shell";
import { portalHref } from "@prism/ui/portal-path";
import { Alert, AlertDescription } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { EVENT_PORTAL_STATEMENT } from "../../sign-in/model/event-portal-copy";
import { NewPasswordFields } from "../../password-setup/views/new-password-fields";
import { ACTIVATION_INVALID_COPY, ACTIVATION_MISSING_COPY, activationProgress, type ActivateView } from "../model/activate-model";
import { useEventActivateViewModel } from "../view-models/use-activate-view-model";

const TITLES: Record<ActivateView, string> = {
  loading: "Set your password",
  set: "Set your password",
  invalid: "This link no longer works",
  done: "You're all set",
};

type ActivateVm = ReturnType<typeof useEventActivateViewModel>;

/** A missing or expired link: say so, who to ask, and back to sign in. */
function InvalidLink({ linkMissing }: { linkMissing: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <p role="alert" className="text-sm text-foreground">
        {linkMissing ? ACTIVATION_MISSING_COPY : ACTIVATION_INVALID_COPY}
      </p>
      <div className="text-sm text-muted-foreground">
        <PrismAccountHelp contact={pmcmSupportContactFromEnvironment()} topic="an expired invitation link" fallback={null} />
      </div>
      <a href={portalHref("/sign-in")} className="text-center text-sm text-primary transition-colors hover:text-primary/80">
        Back to sign in
      </a>
    </div>
  );
}

function SetPasswordForm({ vm }: { vm: ActivateVm }) {
  return (
    <form className="flex flex-col gap-5" onSubmit={(event: FormEvent<HTMLFormElement>) => void vm.activate(event)}>
      <NewPasswordFields
        password={vm.password}
        confirmPassword={vm.confirmPassword}
        showPassword={vm.showPassword}
        checks={vm.checks}
        onPasswordChange={vm.setPassword}
        onConfirmPasswordChange={vm.setConfirmPassword}
        onShowPasswordChange={vm.setShowPassword}
      />

      {vm.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{vm.error}</AlertDescription>
        </Alert>
      ) : null}

      <Button type="submit" disabled={vm.busy || !vm.canSubmit} className={prismAuthSubmitClassName("event")}>
        {vm.busy ? "Processing..." : "Set password"}
      </Button>

      <a href={portalHref("/sign-in")} className="text-center text-sm text-primary transition-colors hover:text-primary/80">
        Back to sign in
      </a>
    </form>
  );
}

function ActivateBody({ vm }: { vm: ActivateVm }) {
  switch (vm.view) {
    case "loading":
      return null;
    case "done":
      return (
        <Button asChild className={prismAuthSubmitClassName("event")}>
          <a href={portalHref("/sign-in")}>Sign in</a>
        </Button>
      );
    case "invalid":
      return <InvalidLink linkMissing={vm.linkMissing} />;
    default:
      return <SetPasswordForm vm={vm} />;
  }
}

function activationSteps(view: ActivateVm["view"]) {
  return view === "set" || view === "done" ? activationProgress(view) : undefined;
}

function activationTitle(vm: ActivateVm): string {
  return vm.view === "invalid" && vm.linkMissing ? "Open the link from your email" : TITLES[vm.view];
}

export function EventActivateView() {
  const vm = useEventActivateViewModel();
  return (
    <PrismAuthShell
      portal="event"
      portalName="Event command"
      statement={EVENT_PORTAL_STATEMENT}
      homeHref={portalHref("/")}
      steps={activationSteps(vm.view)}
      title={activationTitle(vm)}
      description={vm.view === "set" ? "Choose a password for your event portal account." : undefined}
    >
      <ActivateBody vm={vm} />
    </PrismAuthShell>
  );
}
