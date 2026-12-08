"use client";

import { INQUIRY_EVENT_TYPES } from "@prism/types";
import { Checkbox } from "@prism/ui/components/checkbox";
import { FieldLabel } from "@prism/ui/components/field";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Building2,
  GraduationCap,
  HeartHandshake,
  Landmark,
  type LucideIcon,
  MoreHorizontal,
  PartyPopper,
  Presentation,
  Rocket,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@prism/ui/components/alert";
import { Button } from "@prism/ui/components/button";
import { Input } from "@prism/ui/components/input";
import { Textarea } from "@prism/ui/components/textarea";
import { DatePicker } from "@prism/ui/components/date-picker";
import {
  INQUIRY_BUDGET_RANGES,
  INQUIRY_DATE_FLEXIBILITY_OPTIONS,
  INQUIRY_REPLY_PRIORITIES,
  INQUIRY_SEATING_ARRANGEMENTS,
  INQUIRY_STAGE_POSITIONS,
  INQUIRY_VENUE_AREA_OPTIONS,
  INQUIRY_VENUE_STATUSES,
} from "@prism/types";
import { chooseInquiryVenueArea, chooseInquiryVenueCity, formatInquiryDate, formatInquiryPhone, inquiryEventTypeLabel, inquirySourceLabel } from "../../model/inquiry-submit-rules";
import { cn } from "@/app/components/ui/utils";
import type { InquiryForm } from "../../model/inquiry-submit-types";
import {
  INQUIRY_CLIENT_TYPES,
  INQUIRY_OTHER_OPTION,
  INQUIRY_REFERRAL_SOURCES,
  INQUIRY_WIZARD_STEPS,
} from "../../model/inquiry-submit-types";
import { InquiryChoiceGroup } from "./inquiry-choice-group";
import { InquiryVenueField } from "./inquiry-venue-field";

const controlClass = "h-11 rounded-lg border-border-strong bg-white px-3.5 text-base md:text-base";

const EVENT_TYPE_ICONS: Partial<Record<string, LucideIcon>> = {
  "Corporate event": Briefcase,
  Conference: Presentation,
  Gala: Sparkles,
  "Product launch": Rocket,
  "Private celebration": PartyPopper,
  "Training or workshop": GraduationCap,
  Other: MoreHorizontal,
};

const CLIENT_TYPE_ICONS: Partial<Record<string, LucideIcon>> = {
  Corporate: Building2,
  Government: Landmark,
  Individual: User,
  Organization: HeartHandshake,
};

type InquiryUpdate = <K extends keyof InquiryForm>(key: K, value: InquiryForm[K]) => void;
type InquiryStepProps = { form: InquiryForm; update: InquiryUpdate };

const STEP_COPY = [
  { title: "What are you planning?", intro: "Start with the event itself. A working name is fine." },
  { title: "Where, and on what budget?", intro: "Rough answers help PMCM size the team and the venue." },
  { title: "Who should PMCM reply to?", intro: "PMCM replies by email and may call to check details." },
  { title: "Check it, then send it", intro: "This is the brief PMCM receives. Edit anything that is off." },
] as const;

function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  required = false,
  placeholder,
  hint,
  min,
  inputMode,
  autoComplete,
  autoFocus,
}: {
  id: keyof InquiryForm;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
  placeholder?: string;
  hint?: string;
  min?: string;
  inputMode?: "numeric" | "tel" | "email" | "text";
  autoComplete?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className="grid content-start gap-2">
      <label htmlFor={id} className="text-sm font-semibold text-foreground">
        {label}
        {required ? null : <span className="font-normal text-muted-foreground"> (optional)</span>}
      </label>
      <Input
        id={id}
        type={type}
        value={value}
        min={min}
        inputMode={inputMode}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={controlClass}
      />
      {hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function EventStep({ form, update, minDate }: InquiryStepProps & { minDate: string }) {
  return (
    <div className="grid gap-7">
      <InquiryChoiceGroup label="What kind of event?" options={INQUIRY_EVENT_TYPES} icons={EVENT_TYPE_ICONS} value={form.eventType} onChange={(value) => update("eventType", value)} required>
        {form.eventType === INQUIRY_OTHER_OPTION ? (
          <TextField id="eventTypeOther" label="What kind of event is it?" value={form.eventTypeOther} onChange={(value) => update("eventTypeOther", value)} placeholder="For example, Awards night" required autoFocus />
        ) : null}
      </InquiryChoiceGroup>
      <TextField id="eventName" label="Event name" value={form.eventName} onChange={(value) => update("eventName", value)} placeholder="For example, Annual sales kickoff" required />
      <div className="grid gap-7 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <label htmlFor="eventDate" className="text-sm font-semibold text-foreground">Preferred date</label>
          <DatePicker id="eventDate" value={form.eventDate} onValueChange={(value) => update("eventDate", value)} min={minDate} required aria-describedby="eventDate-hint" className={controlClass} />
          <p id="eventDate-hint" className={cn("text-sm", form.eventDate ? "font-medium text-foreground" : "text-muted-foreground")}>
            {form.eventDate ? formatInquiryDate(form.eventDate) : "Month, day, year. Or pick it from the calendar."}
          </p>
        </div>
        <TextField id="expectedGuests" label="Expected guests" type="number" min="1" inputMode="numeric" value={form.expectedGuests} onChange={(value) => update("expectedGuests", value)} placeholder="150" required />
      </div>
      <InquiryChoiceGroup label="How fixed is the date?" options={INQUIRY_DATE_FLEXIBILITY_OPTIONS} value={form.dateFlexibility} onChange={(value) => update("dateFlexibility", value)} />
    </div>
  );
}

function VenueBudgetStep({ form, update }: InquiryStepProps) {
  function updateVenue(venue: Pick<InquiryForm, "venueArea" | "venueCity">) {
    update("venueArea", venue.venueArea);
    update("venueCity", venue.venueCity);
  }
  return (
    <div className="grid gap-7">
      <InquiryChoiceGroup
        label="Venue area"
        options={INQUIRY_VENUE_AREA_OPTIONS}
        value={form.venueArea}
        onChange={(area) => updateVenue(chooseInquiryVenueArea(form, area))}
      />
      <InquiryVenueField area={form.venueArea} value={form.venueCity} onChange={(city) => updateVenue(chooseInquiryVenueCity(form, city))} />
      <InquiryChoiceGroup label="Venue status" options={INQUIRY_VENUE_STATUSES} value={form.venueStatus} onChange={(value) => update("venueStatus", value)} />
      <InquiryChoiceGroup label="Budget range" options={INQUIRY_BUDGET_RANGES} value={form.budgetRange} onChange={(value) => update("budgetRange", value)} required />
      <InquiryChoiceGroup label="How soon do you need a reply?" options={INQUIRY_REPLY_PRIORITIES} value={form.inquiryPriority} onChange={(value) => update("inquiryPriority", value)} required />
      <div className="grid gap-2">
        <label htmlFor="message" className="text-sm font-semibold text-foreground">
          Anything else PMCM should know <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <Textarea
          id="message"
          value={form.message}
          onChange={(event) => update("message", event.target.value)}
          placeholder="Goals, theme, program, timing, or concerns."
          rows={4}
          maxLength={1000}
          className="min-h-28 rounded-lg border-border-strong bg-white px-3.5 py-3 text-base md:text-base"
        />
        <p className="text-right text-sm tabular-nums text-muted-foreground">{form.message.length} / 1000</p>
      </div>
      <fieldset className="grid gap-7 border-t border-border pt-7">
        <legend className="text-sm font-semibold text-foreground">
          Room set-up <span className="font-normal text-muted-foreground">(optional, a preference only)</span>
        </legend>
        <InquiryChoiceGroup label="Seating arrangement" options={INQUIRY_SEATING_ARRANGEMENTS} value={form.seatingArrangement} onChange={(value) => update("seatingArrangement", value)} />
        <InquiryChoiceGroup label="Stage position" options={INQUIRY_STAGE_POSITIONS} value={form.stagePosition} onChange={(value) => update("stagePosition", value)} />
        <div className="grid gap-2">
          <label htmlFor="setupNotes" className="text-sm font-semibold text-foreground">
            Setup notes <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <Textarea
            id="setupNotes"
            value={form.setupNotes}
            onChange={(event) => update("setupNotes", event.target.value)}
            placeholder="For example, a dance floor, a sponsor wall, or a quiet area."
            rows={3}
            maxLength={500}
            className="min-h-24 rounded-lg border-border-strong bg-white px-3.5 py-3 text-base md:text-base"
          />
          <p className="text-right text-sm tabular-nums text-muted-foreground">{form.setupNotes.length} / 500</p>
        </div>
      </fieldset>
    </div>
  );
}

function DetailsStep({ form, update }: InquiryStepProps) {
  return (
    <div className="grid gap-7">
      <div className="grid gap-7 md:grid-cols-2 md:[&>div]:grid-rows-[1fr_auto]">
        <TextField id="clientName" label="Full name" value={form.clientName} onChange={(value) => update("clientName", value)} autoComplete="name" required />
        <TextField id="companyName" label="Company or organisation" value={form.companyName} onChange={(value) => update("companyName", value)} autoComplete="organization" />
        <TextField id="email" label="Email" type="email" inputMode="email" value={form.email} onChange={(value) => update("email", value)} autoComplete="email" required />
        <TextField id="phoneNumber" label="Mobile number" type="tel" inputMode="tel" value={form.phoneNumber} onChange={(value) => update("phoneNumber", formatInquiryPhone(value))} placeholder="0917 123 4567" autoComplete="tel" required />
      </div>
      <InquiryChoiceGroup label="You are booking as" options={INQUIRY_CLIENT_TYPES} icons={CLIENT_TYPE_ICONS} value={form.clientType} onChange={(value) => update("clientType", value)} required />
      <InquiryChoiceGroup label="How did you hear about PMCM?" options={INQUIRY_REFERRAL_SOURCES} value={form.source} onChange={(value) => update("source", value)} required>
        {form.source === INQUIRY_OTHER_OPTION ? (
          <TextField id="sourceOther" label="Where did you hear about PMCM?" value={form.sourceOther} onChange={(value) => update("sourceOther", value)} placeholder="For example, an Instagram post" required autoFocus />
        ) : null}
      </InquiryChoiceGroup>
    </div>
  );
}

function ReviewStep({
  form,
  update,
  error,
  onEdit,
  consentInvalid,
}: InquiryStepProps & { error: string | null; onEdit: (step: number) => void; consentInvalid: boolean }) {
  const groups = [
    { step: 0, title: "Event", rows: [["Name", form.eventName], ["Type", inquiryEventTypeLabel(form)], ["Date", formatInquiryDate(form.eventDate)], ["Date flexibility", form.dateFlexibility], ["Guests", form.expectedGuests]] },
    { step: 1, title: "Venue and budget", rows: [["Venue area", form.venueArea], ["Venue or city", form.venueCity], ["Venue status", form.venueStatus], ["Budget", form.budgetRange], ["Reply needed", form.inquiryPriority], ["Seating", form.seatingArrangement], ["Stage", form.stagePosition], ["Set-up notes", form.setupNotes], ["Notes", form.message]] },
    { step: 2, title: "Your details", rows: [["Name", form.clientName], ["Organisation", form.companyName], ["Email", form.email], ["Mobile", form.phoneNumber], ["Booking as", form.clientType], ["Heard via", inquirySourceLabel(form)]] },
  ] as const;
  return (
    <div className="grid gap-6">
      <div className="grid divide-y divide-border">
        {groups.map((group) => (
          <section key={group.title} aria-label={group.title} className="py-[18px] first:pt-0">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-heading text-base font-semibold text-foreground">{group.title}</h3>
              <button type="button" onClick={() => onEdit(group.step)} className="text-sm font-semibold text-primary hover:text-primary-strong">
                Edit<span className="sr-only"> {group.title.toLowerCase()}</span>
              </button>
            </div>
            <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {group.rows.map(([label, value]) => (
                <div key={label} className={cn("grid grid-cols-[6.25rem_minmax(0,1fr)] gap-3 text-sm sm:grid-cols-[7.5rem_minmax(0,1fr)]", label === "Notes" && "sm:col-span-2")}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className={cn("[overflow-wrap:anywhere]", value ? "text-foreground" : "text-muted-foreground")}>{value || "–"}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>

      <div className="flex items-start gap-3 text-base text-foreground">
        <Checkbox
          id="inquiry-privacy-consent"
          checked={form.privacyConsentAccepted}
          onCheckedChange={(checked) => update("privacyConsentAccepted", checked === true)}
          required
          aria-invalid={consentInvalid}
          aria-describedby={consentInvalid ? "inquiry-validation-error" : undefined}
          className="mt-1 size-5 shrink-0"
        />
        <FieldLabel htmlFor="inquiry-privacy-consent" className="font-normal leading-normal text-foreground">
          PMCM may use these details to review this inquiry and contact me about it.{" "}
          <a href="/privacy" className="font-semibold text-primary hover:text-primary-strong">
            Privacy notice
          </a>
        </FieldLabel>
      </div>

      {error ? (
        <Alert variant="destructive" className="rounded-lg">
          <AlertTitle>The inquiry was not sent</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );
}

export function InquiryStepBody({
  currentStep,
  form,
  update,
  minDate,
  error,
  onEdit,
  consentInvalid = false,
}: InquiryStepProps & { currentStep: number; minDate: string; error: string | null; onEdit: (step: number) => void; consentInvalid?: boolean }) {
  return (
    <section aria-labelledby="inquiry-step-title">
      <h2 id="inquiry-step-title" className="font-serif text-3xl font-normal leading-none text-foreground md:text-4xl">
        {STEP_COPY[currentStep]?.title}
      </h2>
      <p className="mt-2 text-base text-muted-foreground">{STEP_COPY[currentStep]?.intro}</p>
      <div className="mt-7">
        {currentStep === 0 ? <EventStep form={form} update={update} minDate={minDate} /> : null}
        {currentStep === 1 ? <VenueBudgetStep form={form} update={update} /> : null}
        {currentStep === 2 ? <DetailsStep form={form} update={update} /> : null}
        {currentStep === 3 ? <ReviewStep form={form} update={update} error={error} onEdit={onEdit} consentInvalid={consentInvalid} /> : null}
      </div>
    </section>
  );
}

function listInWords(items: string[]) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function InquiryWizardFooter({
  currentStep,
  busy,
  missing,
  onBack,
  onContinue,
}: {
  currentStep: number;
  busy: boolean;
  missing: string[];
  onBack: () => void;
  onContinue: () => void;
}) {
  const isLast = currentStep >= INQUIRY_WIZARD_STEPS.length - 1;
  return (
    <div className="mt-8">
      {missing.length ? (
        <p id="inquiry-validation-error" role="alert" className="mb-4 rounded-lg bg-attention-soft px-4 py-3 text-sm font-medium text-attention">
          {isLast ? "Please confirm that PMCM may use your details before sending your inquiry." : `To continue, add ${listInWords(missing)}.`}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-3">
      {currentStep > 0 ? (
        <Button type="button" variant="outline" onClick={onBack} disabled={busy} className="h-12 rounded-full px-5 text-base">
          <ArrowLeft className="size-4" />
          Back
        </Button>
      ) : (
        <span />
      )}
      {isLast ? (
        <Button type="submit" disabled={busy} className="h-12 rounded-full px-6 text-base">
          {busy ? "Sending…" : "Send inquiry"}
          <Send className="size-4" />
        </Button>
      ) : (
        <Button type="button" onClick={onContinue} disabled={busy} className="h-12 rounded-full px-6 text-base">
          Continue
          <ArrowRight className="size-4" />
        </Button>
      )}
      </div>
    </div>
  );
}
