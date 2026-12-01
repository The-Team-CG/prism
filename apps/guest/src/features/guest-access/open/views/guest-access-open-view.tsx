"use client";

import { FormEvent } from "react";
import { ArrowRight, ChevronRight, TicketCheck } from "lucide-react";
import { portalHref } from "@prism/ui/portal-path";
import { PrismAuthShell, prismAuthSubmitClassName } from "@prism/ui/auth-shell";
import { Alert, AlertDescription } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { Input } from "@prism/ui/components/input";
import { Label } from "@prism/ui/components/label";
import { useGuestAccessOpenViewModel } from "../view-models/use-guest-access-open-view-model";

type OpenVm = ReturnType<typeof useGuestAccessOpenViewModel>;


/** Shown while a scanned link opens the pass, so the guest sees the event is on its way instead of an empty form. */
function OpeningPass() {
  return (
    <section role="status" aria-live="polite" className="grid justify-items-center gap-3 rounded-lg border border-border bg-card px-5 py-8 text-center">
      <span aria-hidden="true" className="size-7 animate-spin rounded-full border-[3px] border-primary/20 border-t-primary" />
      <p className="font-semibold text-foreground">Opening your pass…</p>
      <p className="text-sm text-muted-foreground">No code to type.</p>
    </section>
  );
}

function OpenForm({ vm }: { vm: OpenVm }) {
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void vm.submit();
  }
  return (
    <form className="grid gap-5" onSubmit={onSubmit}>
      <div className="grid gap-1.5">
        <Label htmlFor="event-code">Event code</Label>
        <Input
          id="event-code"
          value={vm.draft.accessCode}
          onChange={(event) => vm.updateAccessCode(event.target.value)}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="From your invitation"
          className="h-11 rounded-lg border-foreground/[0.46] bg-card text-base uppercase placeholder:normal-case placeholder:text-muted-foreground sm:text-sm"
        />
      </div>
      {vm.error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{vm.error}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" disabled={!vm.canSubmit} className={prismAuthSubmitClassName("guest")}>
        {vm.busy ? "Opening…" : "Open my pass"} {vm.busy ? null : <ArrowRight className="size-4" aria-hidden="true" />}
      </Button>
    </form>
  );
}

/**
 * How a guest gets to their pass. Scanning the event's QR opens it with nothing to type; the event code is the
 * fallback, one field and one button. A pass already open on this phone is one tap away.
 */
export function GuestAccessOpenView() {
  const vm = useGuestAccessOpenViewModel();

  return (
    <PrismAuthShell
      portal="guest"
      portalName="Guest pass"
      statement="Your pass to the event."
      title="Open your event pass"
      description="Scan the QR on your invitation, or type the event code."
      footer={
        <div className="space-y-2">
          <p>No QR or code? Ask the registration team at the entrance.</p>
          <p className="text-xs">
            The code opens only this event. Read the{" "}
            <a href={portalHref("/privacy")} className="font-medium text-foreground underline decoration-border underline-offset-4 hover:text-primary">privacy notice</a>{" "}
            before you check in or leave feedback.
          </p>
        </div>
      }
    >
      <div className="grid gap-4">
        {vm.existing && !vm.autoOpening ? (
          <a href={portalHref("/dashboard")} className="flex min-h-14 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-foreground transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <TicketCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-muted-foreground">Your open pass</span>
              <span className="block truncate font-semibold">{vm.existing.eventName}</span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          </a>
        ) : null}
        {vm.autoOpening ? <OpeningPass /> : <OpenForm vm={vm} />}
      </div>
    </PrismAuthShell>
  );
}
