"use client";

import { FileWarning } from "lucide-react";
import { formatPortalDateTime } from "@prism/ui/format-date";
import { Button } from "@prism/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@prism/ui/components/field";
import { Input } from "@prism/ui/components/input";
import { Textarea } from "@prism/ui/components/textarea";
import { LoadingState } from "@prism/ui/components/loading-state";
import { LandingFooter, LandingFormPage, LandingMessagePage, LandingPage, LandingPill } from "@prism/ui/landing";
import { useInquiryEditViewModel, type InquiryEditClosedReason } from "../view-models/use-inquiry-edit-view-model";
import { InlineError } from "@prism/ui/components/error-state";
import { DatePicker } from "@prism/ui/components/date-picker";

const SIGN_IN = { label: "Sign in", href: "/sign-in" };
const FOOTER_LINKS = [{ label: "Home", href: "/" }, { label: "Start an inquiry", href: "/inquiry" }, SIGN_IN];
const CONTROL = "h-12 rounded-xl border-border-strong bg-white px-3.5 text-base md:text-base";

type EditVm = ReturnType<typeof useInquiryEditViewModel>;

export function InquiryEditView({ token }: { token: string }) {
  const vm = useInquiryEditViewModel(token);
  return (
    <LandingPage portal="client">
      <main>
        {vm.status === "closed" ? <EditLinkClosed reason={vm.closedReason} /> : (
          <LandingFormPage
            title={["Edit your", "inquiry."]}
            lede={vm.inquiry
              ? `You can make changes until ${formatPortalDateTime(vm.inquiry.editableUntil)}, or until PMCM reviews your inquiry.`
              : "You can change your inquiry for 24 hours, until PMCM reviews it."}
            action={SIGN_IN}
          >
            {vm.inquiry ? <EditForm vm={vm} /> : <LoadingState label="Opening your inquiry…" shape="form" rows={5} />}
          </LandingFormPage>
        )}
      </main>
      <LandingFooter label="Client portal" links={FOOTER_LINKS} />
    </LandingPage>
  );
}

function EditLinkClosed({ reason }: { reason: InquiryEditClosedReason }) {
  const unavailable = reason === "unavailable";
  return (
    <LandingMessagePage
      action={SIGN_IN}
      icon={<span className="grid size-14 place-items-center rounded-full bg-white text-muted-foreground shadow-[0_6px_16px_-8px_rgba(23,18,22,.3)]"><FileWarning className="size-6" aria-hidden /></span>}
      title={unavailable ? ["We could not", "open your inquiry."] : ["This link", "can't be used."]}
      lede={unavailable
        ? "Something went wrong on our side. Try the link again in a few minutes."
        : "The link is missing, invalid or older than 24 hours. Use the newest link in your email, or send a new inquiry."}
      actions={<LandingPill href="/inquiry" arrow>Send a new inquiry</LandingPill>}
    />
  );
}

function EditForm({ vm }: { vm: EditVm }) {
  return (
    <form className="grid gap-6" onSubmit={(event) => { event.preventDefault(); void vm.save(); }}>
      <h2 className="font-serif text-3xl font-normal leading-none md:text-4xl">{vm.form.eventName || "Your inquiry"}</h2>
      <InlineError message={vm.error} className="px-3 py-2" />
      <Field>
        <FieldLabel htmlFor="inquiry-edit-event-name" requirement="required">Event name</FieldLabel>
        <Input id="inquiry-edit-event-name" required value={vm.form.eventName} onChange={(event) => vm.setField("eventName", event.target.value)} className={CONTROL} />
      </Field>
      <div className="grid gap-6 md:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="inquiry-edit-event-type" requirement="optional">Event type</FieldLabel>
          <Input id="inquiry-edit-event-type" value={vm.form.eventType} onChange={(event) => vm.setField("eventType", event.target.value)} className={CONTROL} />
        </Field>
        <Field>
          <FieldLabel htmlFor="inquiry-edit-event-date" requirement="required">Event date</FieldLabel>
          <DatePicker id="inquiry-edit-event-date" required value={vm.form.eventDate} onValueChange={(value) => vm.setField("eventDate", value)} className={CONTROL} />
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor="inquiry-edit-message" requirement="required">Message to PMCM</FieldLabel>
        <Textarea id="inquiry-edit-message" required rows={5} value={vm.form.message} onChange={(event) => vm.setField("message", event.target.value)} className="rounded-xl border-border-strong bg-white px-3.5 py-3 text-base md:text-base" />
      </Field>
      <Field>
        <FieldLabel htmlFor="inquiry-edit-setup-notes" requirement="optional">Room set-up notes</FieldLabel>
        <Textarea id="inquiry-edit-setup-notes" rows={2} maxLength={500} value={vm.form.setupNotes} onChange={(event) => vm.setField("setupNotes", event.target.value)} className="rounded-xl border-border-strong bg-white px-3.5 py-3 text-base md:text-base" />
        <FieldDescription>Up to 500 characters.</FieldDescription>
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
        <p className="text-sm text-muted-foreground">Venue, budget and your details stay as sent.</p>
        <Button type="submit" disabled={vm.status === "saving"} className="h-12 rounded-full px-6 text-base">{vm.status === "saving" ? "Saving…" : "Save changes"}</Button>
      </div>
      {vm.status === "saved" ? <p role="status" className="text-sm text-foreground">Your changes are saved. PMCM will see the updated inquiry.</p> : null}
    </form>
  );
}
