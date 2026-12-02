"use client";

import { FormEvent } from "react";
import { Check } from "lucide-react";
import { LandingFooter, LandingFormPage, LandingMessagePage, LandingPage, LandingPill, LandingStages } from "@prism/ui/landing";
import { cn } from "@/app/components/ui/utils";
import { INQUIRY_WIZARD_STEPS } from "../model/inquiry-submit-types";
import { useInquirySubmitViewModel } from "../view-models/use-inquiry-submit-view-model";
import { InquiryNextSteps } from "./sections/inquiry-next-steps";
import { InquiryStepBody, InquiryWizardFooter } from "./sections/inquiry-submit-steps";

const SIGN_IN = { label: "Sign in", href: "/sign-in" };
const FOOTER_LINKS = [{ label: "Home", href: "/" }, { label: "Start an inquiry", href: "/inquiry" }, SIGN_IN];

const STAGES: [string, string][] = [
  ["Inquiry", "Sent today"],
  ["Proposal", "PMCM drafts it"],
  ["Conforme", "Sign to open planning"],
  ["Planning", "In your portal"],
  ["Event day", "Coordinators on site"],
  ["After", "Final billing"],
];

/** The four steps on one line in the portal's colour; a step already done can be reopened. */
function InquiryProgress({ currentStep, onGoTo }: { currentStep: number; onGoTo: (step: number) => void }) {
  const last = INQUIRY_WIZARD_STEPS.length - 1;
  return (
    <ol className="relative mb-7 grid grid-cols-4" aria-label="Inquiry steps">
      <span aria-hidden className="absolute left-3 right-[calc(25%-12px)] top-[11px] h-0.5 bg-border" />
      <span aria-hidden className="absolute left-3 top-[11px] h-0.5 bg-primary transition-[width] duration-500" style={{ width: `${(currentStep / last) * 75}%` }} />
      {INQUIRY_WIZARD_STEPS.map((step, index) => {
        const done = index < currentStep;
        const active = index === currentStep;
        const content = (
          <>
            <span aria-hidden className={cn("mb-2 grid size-6 place-items-center rounded-full text-primary-foreground", done && "bg-primary", active && "bg-primary shadow-[0_0_0_5px_var(--color-primary-soft)]", !done && !active && "bg-white shadow-[inset_0_0_0_2px_var(--color-border)]")}>
              {done ? <Check className="size-3.5" strokeWidth={3} /> : null}
            </span>
            <span className={cn("hidden text-left text-[13px] sm:block", active ? "font-bold text-foreground" : "text-muted-foreground")}>{step}</span>
          </>
        );
        return (
          <li key={step} aria-current={active ? "step" : undefined} className="relative">
            {done ? (
              <button type="button" onClick={() => onGoTo(index)} aria-label={`Back to ${step}`} className="block rounded-sm text-left hover:[&>span]:text-foreground">{content}</button>
            ) : content}
            {active ? <span className="text-[13px] font-bold text-foreground sm:hidden">{step}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

function InquirySent({ onReset, editToken }: { onReset: () => void; editToken?: string }) {
  return (
    <LandingMessagePage
      action={SIGN_IN}
      icon={<span className="grid size-14 place-items-center rounded-full bg-success text-white"><Check className="size-7" strokeWidth={3} aria-hidden /></span>}
      title={["Inquiry sent.", "We'll be in touch."]}
      lede={(
        <>
          <p>PMCM will review your event and email you. If PMCM takes it on, you&apos;ll get a link to open your client account.</p>
          {editToken ? <p className="mt-2 text-sm">You can edit your inquiry for 24 hours, until PMCM reviews it. The link is also in your email.</p> : null}
        </>
      )}
      actions={(
        <>
          {editToken ? <LandingPill quiet href={`/inquiry/edit?token=${encodeURIComponent(editToken)}`}>Edit your inquiry</LandingPill> : null}
          <LandingPill href="/" arrow>Back to home</LandingPill>
        </>
      )}
    >
      <button type="button" onClick={onReset} className="mt-4 min-h-11 text-sm font-semibold text-primary hover:text-primary-strong">Send another inquiry</button>
      <LandingStages steps={STAGES} className="mt-12 md:mt-14" />
    </LandingMessagePage>
  );
}

/** The client's inquiry: four short steps on a card rising out of the landing's dither, then where it goes next. */
export function InquirySubmitView() {
  const { form, missing, currentStep, submitted, busy, error, minDate, update, nextStep, previousStep, goToStep, submit, resetSubmitted, receipt } =
    useInquirySubmitViewModel();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit();
  }

  return (
    <LandingPage portal="client">
      <main>
        {submitted ? <InquirySent onReset={resetSubmitted} editToken={receipt?.editToken} /> : (
          <LandingFormPage
            title={["Tell PMCM about", "your event."]}
            lede="Four short steps. PMCM reviews every inquiry and replies by email."
            action={SIGN_IN}
            after={<InquiryNextSteps />}
          >
            <InquiryProgress currentStep={currentStep} onGoTo={goToStep} />
            <form noValidate onSubmit={onSubmit}>
              <InquiryStepBody currentStep={currentStep} form={form} update={update} minDate={minDate} error={error} onEdit={goToStep} consentInvalid={missing.includes("your consent")} />
              <InquiryWizardFooter currentStep={currentStep} busy={busy} missing={missing} onBack={previousStep} onContinue={nextStep} />
            </form>
          </LandingFormPage>
        )}
      </main>
      <LandingFooter label="Client portal" links={FOOTER_LINKS} />
    </LandingPage>
  );
}
