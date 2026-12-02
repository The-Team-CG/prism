"use client";

import { portalHref } from "@prism/ui/portal-path";
import { PrismAuthShell } from "@prism/ui/auth-shell";
import { PrismAuthAlternative, PrismAuthEmailField, PrismAuthError, PrismAuthHelp, PrismAuthPasswordField, PrismAuthSubmit, PrismEmailCodeStep } from "@prism/ui/auth-form";
import { EMAIL_SIGN_IN_CODE_TTL_MINUTES } from "@prism/types";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@prism/ui/components/button";
import { SignInCodeStep } from "@prism/ui/sign-in-code-step";
import { SUPPLIER_PORTAL_STATEMENT } from "../model/supplier-portal-copy";
import { pmcmSupportContactFromEnvironment, portalUrlsFromEnvironment } from "@/lib/portal-urls";
import { portalUrlFor } from "@prism/types";
import { useSupplierSignInViewModel } from "../view-models/use-supplier-sign-in-view-model";

function ExistingSessionBanner({ name, organization }: { name: string; organization: string }) {
  return (
    <a
      href={portalHref("/dashboard")}
      className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-primary/40"
    >
      <div>
        <p className="text-sm font-semibold text-foreground">Continue as {name}</p>
        <p className="text-sm text-muted-foreground">{organization}</p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}

/** A supplier without an account asks PMCM to approve one, from inside "Trouble signing in?". */
function AccessRequest({ busy, consentAccepted, onConsentChange, onRequest }: {
  busy: boolean;
  consentAccepted: boolean;
  onConsentChange: (accepted: boolean) => void;
  onRequest: () => void;
}) {
  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-4">
      <p className="text-sm font-medium text-foreground">Ask PMCM for supplier access</p>
      <p className="text-sm text-muted-foreground">Enter your email above. A coordinator reviews the request and turns your access on.</p>
      <label className="flex items-start gap-3 text-sm text-muted-foreground">
        <input type="checkbox" checked={consentAccepted} onChange={(e) => onConsentChange(e.target.checked)} className="mt-1 size-4 accent-primary" />
        <span>PMCM may use my details to review this request.</span>
      </label>
      <Button type="button" variant="outline" disabled={busy || !consentAccepted} onClick={onRequest} className="h-10 w-full rounded-lg text-sm font-semibold">
        <ShieldCheck className="size-4" /> Request access
      </Button>
    </div>
  );
}

type SupplierSignInVm = ReturnType<typeof useSupplierSignInViewModel>;

function CodeForm({ vm }: { vm: SupplierSignInVm }) {
  return (
    <form className="flex flex-col gap-5" onSubmit={vm.submit} noValidate>
      <SignInCodeStep code={vm.code} onCodeChange={vm.setCode} busy={vm.busy} invalid={Boolean(vm.error)} errorId="supplier-sign-in-error" onBack={vm.backToPassword} />
      <PrismAuthError id="supplier-sign-in-error" message={vm.error} />
      <PrismAuthSubmit portal="supplier" busy={vm.busy} disabled={vm.code.length !== 6} label="Verify code" busyLabel="Checking..." />
    </form>
  );
}

function CredentialsForm({ vm }: { vm: SupplierSignInVm }) {
  return (
    <form className="flex flex-col gap-5" onSubmit={vm.submit}>
      <PrismAuthEmailField value={vm.draft.email} onChange={vm.updateEmail} placeholder="supplier@example.com" errorId={vm.error ? "supplier-sign-in-error" : undefined} />
      {vm.method === "password" ? (
        <PrismAuthPasswordField
          value={vm.draft.password}
          onChange={vm.updatePassword}
          shown={vm.showPassword}
          onToggleShown={() => vm.setShowPassword((shown) => !shown)}
          forgotHref={portalHref("/password-reset")}
          errorId={vm.error ? "supplier-sign-in-error" : undefined}
        />
      ) : null}
      <PrismAuthError id="supplier-sign-in-error" message={vm.error} />
      {vm.notice ? (
        <p role="status" className="text-sm text-foreground">
          {vm.notice}
        </p>
      ) : null}
      <PrismAuthSubmit
        portal="supplier"
        busy={vm.busy}
        label={vm.method === "code" ? "Email me a sign-in code" : "Sign in"}
        busyLabel={vm.method === "code" ? "Sending..." : "Signing in..."}
      />
      <PrismAuthAlternative>
        <Button type="button" variant="outline" className="h-11 w-full rounded-lg text-sm font-semibold" onClick={() => vm.chooseMethod(vm.method === "code" ? "password" : "code")}>
          {vm.method === "code" ? "Sign in with password" : "Email me a code instead"}
        </Button>
      </PrismAuthAlternative>
    </form>
  );
}

export function SupplierSignInView() {
  const vm = useSupplierSignInViewModel();

  return (
    <PrismAuthShell
      portal="supplier"
      portalName="Supplier portal"
      statement={SUPPLIER_PORTAL_STATEMENT}
      homeHref={portalHref("/")}
      title="Sign in"
      description="Use the email PMCM has for you."
      footer={
        <PrismAuthHelp
          contact={pmcmSupportContactFromEnvironment()}
          topic="supplier portal access"
          links={[
            { href: portalHref("/apply"), label: "Apply to become a PMCM supplier" },
            { href: portalHref("/status"), label: "Check an application" },
            { href: `${portalUrlFor("client", portalUrlsFromEnvironment())}/start`, label: "I'm a client or on the PMCM team" },
          ]}
        >
          <AccessRequest
            busy={vm.busy}
            consentAccepted={vm.approvalConsentAccepted}
            onConsentChange={vm.setApprovalConsentAccepted}
            onRequest={() => void vm.requestApproval()}
          />
        </PrismAuthHelp>
      }
    >
      {vm.existing ? (
        <div className="mb-6">
          <ExistingSessionBanner name={vm.existing.name} organization={vm.existing.organization} />
        </div>
      ) : null}

      {vm.twoStepToken ? <CodeForm vm={vm} /> : vm.codeSentTo ? (
      <form className="flex flex-col gap-5" onSubmit={vm.submit} noValidate>
        <PrismEmailCodeStep
          email={vm.codeSentTo}
          code={vm.emailCode}
          onCodeChange={vm.setEmailCode}
          busy={vm.busy}
          invalid={Boolean(vm.error)}
          errorId="supplier-sign-in-error"
          resendIn={vm.resendIn}
          onResend={vm.resendEmailCode}
          onChangeEmail={vm.changeEmail}
          ttlMinutes={EMAIL_SIGN_IN_CODE_TTL_MINUTES}
        />
        <PrismAuthError id="supplier-sign-in-error" message={vm.error} />
        <PrismAuthSubmit portal="supplier" busy={vm.busy} disabled={vm.emailCode.length !== 6} label="Continue" busyLabel="Checking..." />
      </form>
      ) : (
        <CredentialsForm vm={vm} />
      )}

    </PrismAuthShell>
  );
}
