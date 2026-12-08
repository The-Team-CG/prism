import {
  createPrismInquirySchema,
  inquiryPrefillFromSearchParams,
  parseContract,
  prismCalendarDateKey,
  type CreatePrismInquiryInput,
} from "@prism/types";
import type { InquiryForm, InquiryVenueArea } from "./inquiry-submit-types";
import { INQUIRY_OTHER_OPTION, INQUIRY_REFERRAL_SOURCES, INQUIRY_VENUE_AREA_OPTIONS, INQUIRY_VENUE_AREAS, INQUIRY_WIZARD_STEPS } from "./inquiry-submit-types";

function hasText(value: string) {
  return Boolean(value.trim());
}

function hasChoice(choice: string, otherDetail: string) {
  return choice === INQUIRY_OTHER_OPTION ? hasText(otherDetail) : Boolean(choice);
}

function isContactStepValid(form: InquiryForm) {
  return (
    hasText(form.clientName) &&
    hasText(form.email) &&
    hasText(form.phoneNumber) &&
    Boolean(form.clientType) &&
    hasChoice(form.source, form.sourceOther)
  );
}

function isEventStepValid(form: InquiryForm) {
  return hasText(form.eventName) && hasChoice(form.eventType, form.eventTypeOther) && Boolean(form.eventDate) && hasText(form.expectedGuests);
}

export function inquiryEventTypeLabel(form: InquiryForm): string {
  return form.eventType === INQUIRY_OTHER_OPTION ? form.eventTypeOther.trim() || form.eventType : form.eventType;
}

export function inquirySourceLabel(form: InquiryForm): string {
  return form.source === INQUIRY_OTHER_OPTION && hasText(form.sourceOther) ? `Other: ${form.sourceOther.trim()}` : form.source;
}

function groupDigits(digits: string, sizes: number[]): string {
  const parts: string[] = [];
  let index = 0;
  for (const size of sizes) {
    if (index >= digits.length) break;
    parts.push(digits.slice(index, index + size));
    index += size;
  }
  if (index < digits.length) parts.push(digits.slice(index));
  return parts.join(" ");
}

export function formatInquiryPhone(value: string): string {
  const international = value.trimStart().startsWith("+");
  const digits = value.replace(/\D/g, "").slice(0, international ? 15 : 11);
  if (!international) return groupDigits(digits, [4, 3, 4]);
  return `+${digits.startsWith("63") ? groupDigits(digits, [2, 3, 3, 4]) : digits}`;
}

function isBudgetStepValid(form: InquiryForm) {
  return Boolean(form.budgetRange && form.inquiryPriority);
}

const INQUIRY_STEP_VALIDATORS: Record<number, (form: InquiryForm) => boolean> = {
  0: isEventStepValid,
  1: isBudgetStepValid,
  2: isContactStepValid,
};

export function isInquiryStepValid(form: InquiryForm, step: number): boolean {
  const validator = INQUIRY_STEP_VALIDATORS[step];
  if (validator) return validator(form);
  return form.privacyConsentAccepted;
}

export function canAdvanceInquiryStep(form: InquiryForm, step: number): boolean {
  return isInquiryStepValid(form, step) && step < INQUIRY_WIZARD_STEPS.length - 1;
}

export function applyInquiryPrefill(
  form: InquiryForm,
  params: { get(name: string): string | null },
): InquiryForm {
  const prefill = inquiryPrefillFromSearchParams(params);
  const source =
    prefill.source && (INQUIRY_REFERRAL_SOURCES as readonly string[]).includes(prefill.source)
      ? prefill.source
      : form.source;
  return {
    ...form,
    source,
    channel: prefill.channel ?? form.channel,
  };
}

export function nextInquiryStep(step: number): number {
  return Math.min(step + 1, INQUIRY_WIZARD_STEPS.length - 1);
}

export function previousInquiryStep(step: number): number {
  return Math.max(step - 1, 0);
}

type InquiryVenue = Pick<InquiryForm, "venueArea" | "venueCity">;

export function inquiryVenueAreaOf(city: string): InquiryVenueArea | undefined {
  return INQUIRY_VENUE_AREA_OPTIONS.find((area) => (INQUIRY_VENUE_AREAS[area] as readonly string[]).includes(city));
}

export function inquiryCitySuggestions(area: string, query: string): readonly string[] {
  const typed = query.trim().toLowerCase();
  const chosen = INQUIRY_VENUE_AREA_OPTIONS.filter((option) => !area || option === area);
  const areas = typed ? [...chosen, ...INQUIRY_VENUE_AREA_OPTIONS.filter((option) => !chosen.includes(option))] : chosen;
  return areas.flatMap((option) => INQUIRY_VENUE_AREAS[option]).filter((city) => city.toLowerCase().includes(typed));
}

export function chooseInquiryVenueArea(venue: InquiryVenue, area: string): InquiryVenue {
  const cityArea = inquiryVenueAreaOf(venue.venueCity);
  return { venueArea: area, venueCity: cityArea && cityArea !== area ? "" : venue.venueCity };
}

export function chooseInquiryVenueCity(venue: InquiryVenue, city: string): InquiryVenue {
  return { venueArea: inquiryVenueAreaOf(city) ?? venue.venueArea, venueCity: city };
}

function noteOrFallback(value: string, fallback = "Not provided") {
  return value || fallback;
}

function buildInquiryReviewNotes(form: InquiryForm) {
  return [
    `Phone: ${noteOrFallback(form.phoneNumber)}`,
    `Expected guests: ${noteOrFallback(form.expectedGuests)}`,
    `Venue area: ${noteOrFallback(form.venueArea)}`,
    `Venue or city: ${noteOrFallback(form.venueCity)}`,
    `Venue status: ${noteOrFallback(form.venueStatus)}`,
    `Date flexibility: ${noteOrFallback(form.dateFlexibility)}`,
    `Budget range: ${noteOrFallback(form.budgetRange)}`,
    `Inquiry priority: ${noteOrFallback(form.inquiryPriority)}`,
    "",
    "Client notes:",
    noteOrFallback(form.message, "No additional notes provided."),
  ].join("\n");
}

export function buildInquiryPayload(form: InquiryForm): CreatePrismInquiryInput {
  const reviewNotes = buildInquiryReviewNotes(form);

  return parseContract(
    createPrismInquirySchema,
    {
      clientName: form.clientName.trim(),
      companyName: form.companyName.trim() || undefined,
      email: form.email.trim(),
      eventName: form.eventName.trim(),
      eventType: inquiryEventTypeLabel(form) || undefined,
      eventDate: form.eventDate,
      clientType: form.clientType,
      source: form.source,
      channel: form.channel.trim() || undefined,
      referralDetails: form.source === INQUIRY_OTHER_OPTION ? form.sourceOther.trim() || undefined : undefined,
      message: reviewNotes,
      seatingArrangement: form.seatingArrangement || undefined,
      stagePosition: form.stagePosition || undefined,
      setupNotes: form.setupNotes.trim() || undefined,
      privacyConsentAccepted: form.privacyConsentAccepted,
      privacyNoticeVersion: form.privacyNoticeVersion,
      marketingConsentAccepted: form.marketingConsentAccepted,
    },
    "Create inquiry",
  );
}

export function mapInquirySubmitError(error: unknown, fallback = "Unable to submit inquiry"): string {
  if (error instanceof TypeError) {
    return "PMCM could not be reached. Check your connection and send again; your answers are still here.";
  }
  if (error instanceof Error && error.message.trim()) {
    const stripped = error.message.replace(/^Create inquiry failed validation:\s*/i, "");
    return stripped || error.message;
  }
  return fallback;
}

export function inquiryMinDate(now: Date = new Date()): string {
  return prismCalendarDateKey(now);
}

export function formatInquiryDate(value: string): string {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-PH", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

const REQUIRED_BY_STEP: Record<number, Array<[keyof InquiryForm, string]>> = {
  0: [["eventType", "the kind of event"], ["eventTypeOther", "what kind of event it is"], ["eventName", "an event name"], ["eventDate", "a date"], ["expectedGuests", "the guest count"]],
  1: [["budgetRange", "a budget range"], ["inquiryPriority", "how soon you need a reply"]],
  2: [["clientName", "your name"], ["email", "your email"], ["phoneNumber", "a mobile number"], ["clientType", "who you are booking as"], ["source", "how you heard about PMCM"], ["sourceOther", "where you heard about PMCM"]],
  3: [["privacyConsentAccepted", "your consent"]],
};

export function missingInquiryFields(form: InquiryForm, step: number): string[] {
  return (REQUIRED_BY_STEP[step] ?? [])
    .filter(([key]) => {
      if (key === "eventTypeOther") return form.eventType === INQUIRY_OTHER_OPTION && !hasText(form.eventTypeOther);
      if (key === "sourceOther") return form.source === INQUIRY_OTHER_OPTION && !hasText(form.sourceOther);
      const value = form[key];
      return typeof value === "boolean" ? !value : !String(value).trim();
    })
    .map(([, label]) => label);
}
