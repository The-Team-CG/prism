"use client";

import { CircleCheck, FileWarning } from "lucide-react";
import {
  INQUIRY_BUDGET_RANGES,
  INQUIRY_DATE_FLEXIBILITY_OPTIONS,
  INQUIRY_QUESTION_LABELS,
  INQUIRY_VENUE_STATUSES,
  type InquiryAskableField,
} from "@prism/types";
import { formatPortalDate } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { Field, FieldLabel } from "@prism/ui/components/field";
import { Input } from "@prism/ui/components/input";
import { Textarea } from "@prism/ui/components/textarea";
import { LoadingState } from "@prism/ui/components/loading-state";
import { LandingFooter, LandingFormPage, LandingMessagePage, LandingPage, LandingPill } from "@prism/ui/landing";
import { InquiryChoiceGroup } from "../../submit/views/sections/inquiry-choice-group";
import { useInquiryQuestionsViewModel, type InquiryQuestionsClosedReason } from "../view-models/use-inquiry-questions-view-model";
import { InlineError } from "@prism/ui/components/error-state";

const SIGN_IN = { label: "Sign in", href: "/sign-in" };
const FOOTER_LINKS = [{ label: "Home", href: "/" }, { label: "Start an inquiry", href: "/inquiry" }, SIGN_IN];
const CONTROL = "h-12 rounded-xl border-border-strong bg-white px-3.5 text-base md:text-base";
const CHOICES: Partial<Record<InquiryAskableField, readonly string[]>> = {
  venueStatus: INQUIRY_VENUE_STATUSES,
  dateFlexibility: INQUIRY_DATE_FLEXIBILITY_OPTIONS,
  budgetRange: INQUIRY_BUDGET_RANGES,
};
const INPUT_TYPES: Partial<Record<InquiryAskableField, { type: string; inputMode?: "numeric" | "tel" }>> = {
  eventDate: { type: "date" },
  expectedGuests: { type: "text", inputMode: "numeric" },
  phone: { type: "tel", inputMode: "tel" },
};

const CLOSED_COPY: Record<InquiryQuestionsClosedReason, { title: [string, string]; lede: string }> = {
  answered: { title: ["Thanks, PMCM", "has your answers."], lede: "PMCM will reply by email. Reply to that email if anything else changes." },
  cancelled: { title: ["PMCM no longer", "needs these answers."], lede: "Your inquiry is still with PMCM. Reply to their email if something changed." },
  expired: { title: ["This link", "has expired."], lede: "Reply to PMCM's email with your answers, or ask them to send a new link." },
  invalid: { title: ["This link", "can't be used."], lede: "The link is missing or invalid. Use the newest link in your email." },
  unavailable: { title: ["We could not", "open your questions."], lede: "Something went wrong on our side. Try the link again in a few minutes." },
};

type QuestionsVm = ReturnType<typeof useInquiryQuestionsViewModel>;

export function InquiryQuestionsView({ token }: { token: string }) {
  const vm = useInquiryQuestionsViewModel(token);
  const finished = vm.status === "sent" ? "answered" : vm.status === "closed" ? vm.closedReason : null;
  return (
    <LandingPage portal="client">
      <main>
        {finished ? <QuestionsClosed reason={finished} /> : (
          <LandingFormPage
            title={["A few questions", "from PMCM."]}
            lede={vm.questions
              ? `${vm.questions.askedBy} needs these details about ${vm.questions.eventName} before replying. Answer what you can by ${formatPortalDate(vm.questions.expiresAt)}.`
              : "PMCM needs a few details before replying to your inquiry."}
            action={SIGN_IN}
          >
            {vm.questions ? <QuestionsForm vm={vm} /> : <LoadingState label="Opening the questions…" shape="form" rows={4} />}
          </LandingFormPage>
        )}
      </main>
      <LandingFooter label="Client portal" links={FOOTER_LINKS} />
    </LandingPage>
  );
}

function QuestionsClosed({ reason }: { reason: InquiryQuestionsClosedReason }) {
  const copy = CLOSED_COPY[reason];
  const Icon = reason === "answered" ? CircleCheck : FileWarning;
  return (
    <LandingMessagePage
      action={SIGN_IN}
      icon={<span className="grid size-14 place-items-center rounded-full bg-white text-muted-foreground shadow-[0_6px_16px_-8px_rgba(23,18,22,.3)]"><Icon className="size-6" aria-hidden /></span>}
      title={copy.title}
      lede={copy.lede}
      actions={<LandingPill href="/" arrow>Back to home</LandingPill>}
    />
  );
}

function QuestionField({ vm, field }: { vm: QuestionsVm; field: InquiryAskableField }) {
  const label = INQUIRY_QUESTION_LABELS[field];
  const value = vm.answers[field] ?? "";
  const choices = CHOICES[field];
  if (choices) return <InquiryChoiceGroup label={label} options={choices} value={value} onChange={(next) => vm.setAnswer(field, next)} />;
  const input = INPUT_TYPES[field] ?? { type: "text" };
  return (
    <Field>
      <FieldLabel htmlFor={`inquiry-question-${field}`} requirement="optional">{label}</FieldLabel>
      <Input id={`inquiry-question-${field}`} type={input.type} inputMode={input.inputMode} maxLength={200} value={value} onChange={(event) => vm.setAnswer(field, event.target.value)} className={CONTROL} />
    </Field>
  );
}

function QuestionsForm({ vm }: { vm: QuestionsVm }) {
  const questions = vm.questions!;
  return (
    <form className="grid gap-6" onSubmit={(event) => { event.preventDefault(); void vm.send(); }}>
      <h2 className="font-serif text-3xl font-normal leading-none md:text-4xl">{questions.eventName}</h2>
      {questions.note ? (
        <blockquote className="rounded-xl bg-surface-raised px-4 py-3 text-base text-foreground">
          <p className="whitespace-pre-wrap">&ldquo;{questions.note}&rdquo;</p>
          <footer className="mt-1 text-sm text-muted-foreground">{questions.askedBy}, PMCM</footer>
        </blockquote>
      ) : null}
      <InlineError message={vm.error} className="px-3 py-2" />
      {questions.fields.map((field) => <QuestionField key={field} vm={vm} field={field} />)}
      <Field>
        <FieldLabel htmlFor="inquiry-question-message" requirement="optional">{questions.note ? "Your reply" : "Anything else PMCM should know"}</FieldLabel>
        <Textarea id="inquiry-question-message" rows={4} maxLength={2000} value={vm.message} onChange={(event) => vm.setMessage(event.target.value)} className="rounded-xl border-border-strong bg-white px-3.5 py-3 text-base md:text-base" />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <p className="text-sm text-muted-foreground">Your answers go straight to {questions.askedBy}.</p>
        <Button type="submit" disabled={vm.status === "sending"} className="h-12 rounded-full px-6 text-base">{vm.status === "sending" ? "Sending…" : "Send answers"}</Button>
      </div>
    </form>
  );
}
