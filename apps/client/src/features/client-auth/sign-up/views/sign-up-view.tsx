"use client";

import { PrismAuthShell } from "@prism/ui/auth-shell";
import { portalHref } from "@prism/ui/portal-path";
import { Button } from "@prism/ui/components/button";
import { CLIENT_PORTAL_STATEMENT } from "../../sign-in/model/client-portal-copy";

export function SignUpView() {
  return (
    <PrismAuthShell
      portal="client"
      portalName="Client portal"
      statement={CLIENT_PORTAL_STATEMENT}
      homeHref="/"
      title="How client accounts work"
      description="PMCM opens your account when it accepts your inquiry, and emails you a link to it. There you answer your event briefing and review PMCM's proposal."
    >
      <div className="flex flex-col gap-6">
        <Button asChild className="h-11 w-full rounded-lg text-sm font-semibold shadow-none hover:shadow-none">
          <a href={portalHref("/inquiry")}>Start an inquiry</a>
        </Button>
        <p className="text-sm leading-6 text-muted-foreground">
          Already invited? Open the link in PMCM&apos;s email, or{" "}
          <a href={portalHref("/sign-in")} className="text-primary transition-colors hover:text-primary/80">
            sign in with your email
          </a>
          .
        </p>
      </div>
    </PrismAuthShell>
  );
}
