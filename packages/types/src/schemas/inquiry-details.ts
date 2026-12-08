import { z } from "zod";
import { isoDateStringSchema } from "./common.js";

export const INQUIRY_DATE_FLEXIBILITY_OPTIONS = ["Fixed date", "Flexible by a few days", "Flexible by a few weeks", "Still deciding"] as const;
export const INQUIRY_VENUE_AREAS = {
  "Metro Manila": ["Makati", "Taguig (BGC)", "Pasay", "Manila", "Quezon City", "Pasig (Ortigas)", "Mandaluyong", "Parañaque", "Muntinlupa (Alabang)"],
  "Out of town": ["Tagaytay", "Clark, Pampanga", "Baguio", "Cebu City", "Iloilo City", "Davao City"],
} as const satisfies Record<string, readonly string[]>;
export type InquiryVenueArea = keyof typeof INQUIRY_VENUE_AREAS;
export const INQUIRY_VENUE_AREA_OPTIONS = Object.keys(INQUIRY_VENUE_AREAS) as InquiryVenueArea[];
export const INQUIRY_VENUE_STATUSES = ["Confirmed", "Shortlisted", "Still looking", "Not applicable yet"] as const;
export const INQUIRY_BUDGET_RANGES = ["Below PHP 50k", "PHP 50k-150k", "PHP 150k-500k", "PHP 500k-1M", "PHP 1M+", "TBD / Flexible"] as const;
export const INQUIRY_REPLY_PRIORITIES = ["Standard", "Urgent", "Date-sensitive"] as const;
export type InquiryReplyPriority = (typeof INQUIRY_REPLY_PRIORITIES)[number];

export const INQUIRY_REPLY_HOURS: Record<InquiryReplyPriority, number> = { Urgent: 4, "Date-sensitive": 8, Standard: 24 };
export const INQUIRY_MAX_GUESTS = 100_000;

const venueAreaSchema = z.enum(INQUIRY_VENUE_AREA_OPTIONS as [InquiryVenueArea, ...InquiryVenueArea[]]);
const expectedGuestsSchema = z.number().int().positive().max(INQUIRY_MAX_GUESTS);

export const inquiryStructuredDetailsSchema = z.object({
  phone: z.string().trim().max(40).optional(),
  expectedGuests: expectedGuestsSchema.optional(),
  venueArea: venueAreaSchema.optional(),
  venueCity: z.string().trim().max(160).optional(),
  venueStatus: z.enum(INQUIRY_VENUE_STATUSES).optional(),
  dateFlexibility: z.enum(INQUIRY_DATE_FLEXIBILITY_OPTIONS).optional(),
  budgetRange: z.enum(INQUIRY_BUDGET_RANGES).optional(),
  replyPriority: z.enum(INQUIRY_REPLY_PRIORITIES).optional(),
});
export type InquiryStructuredDetailsInput = z.infer<typeof inquiryStructuredDetailsSchema>;

export interface PrismInquiryStructuredDetails {
  phone: string | null;
  expectedGuests: number | null;
  venueArea: string | null;
  venueCity: string | null;
  venueStatus: string | null;
  dateFlexibility: string | null;
  budgetRange: string | null;
  replyPriority: string | null;
}

export const INQUIRY_CORRECTABLE_FIELDS = [
  "eventName", "eventType", "eventDate", "expectedGuests", "phone",
  "venueArea", "venueCity", "venueStatus", "dateFlexibility", "budgetRange",
] as const;
export type InquiryCorrectableField = (typeof INQUIRY_CORRECTABLE_FIELDS)[number];

export const INQUIRY_FIELD_LABELS: Record<InquiryCorrectableField, string> = {
  eventName: "Event name",
  eventType: "Event type",
  eventDate: "Event date",
  expectedGuests: "Guests",
  phone: "Phone",
  venueArea: "Venue area",
  venueCity: "Venue or city",
  venueStatus: "Venue status",
  dateFlexibility: "Date flexibility",
  budgetRange: "Budget",
};

const REQUIRED_FIELDS: ReadonlySet<InquiryCorrectableField> = new Set(["eventName", "eventDate"]);

const FIELD_VALUE_SCHEMAS: Partial<Record<InquiryCorrectableField, z.ZodType>> = {
  eventDate: isoDateStringSchema,
  expectedGuests: z.coerce.number().pipe(expectedGuestsSchema),
  venueArea: venueAreaSchema,
  venueStatus: z.enum(INQUIRY_VENUE_STATUSES),
  dateFlexibility: z.enum(INQUIRY_DATE_FLEXIBILITY_OPTIONS),
  budgetRange: z.enum(INQUIRY_BUDGET_RANGES),
};

export function inquiryFieldValueError(field: InquiryCorrectableField, value: string): string | null {
  if (!value) return REQUIRED_FIELDS.has(field) ? `${INQUIRY_FIELD_LABELS[field]} cannot be blank` : null;
  const valueSchema = FIELD_VALUE_SCHEMAS[field];
  return valueSchema && !valueSchema.safeParse(value).success ? `That is not a valid ${INQUIRY_FIELD_LABELS[field].toLowerCase()}` : null;
}

export const correctInquiryDetailSchema = z.object({
  field: z.enum(INQUIRY_CORRECTABLE_FIELDS),
  value: z.string().trim().max(200),
  reason: z.string().trim().min(1, "Give a reason").max(500),
}).strict().superRefine((input, ctx) => {
  const error = inquiryFieldValueError(input.field, input.value);
  if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["value"], message: error });
});
export type CorrectInquiryDetailInput = z.infer<typeof correctInquiryDetailSchema>;

export const inquiryDetailChangeSchema = z.object({
  id: z.string(),
  inquiryId: z.string(),
  field: z.enum(INQUIRY_CORRECTABLE_FIELDS),
  fromValue: z.string(),
  toValue: z.string(),
  reason: z.string(),
  changedBy: z.string(),
  changedAt: z.string(),
});
export type PrismInquiryDetailChange = z.infer<typeof inquiryDetailChangeSchema>;

type InquiryAskSource = Partial<PrismInquiryStructuredDetails>;

export interface InquiryAskLine {
  label: string;
  value: string;
}

function venueLine(inquiry: InquiryAskSource): string {
  const place = [inquiry.venueCity, inquiry.venueArea && inquiry.venueArea !== inquiry.venueCity ? inquiry.venueArea : null].filter(Boolean).join(", ");
  return [place, inquiry.venueStatus ? inquiry.venueStatus.toLowerCase() : null].filter(Boolean).join(" · ");
}

export function inquiryAskLines(inquiry: InquiryAskSource): InquiryAskLine[] {
  const lines: Array<[string, string | null | undefined]> = [
    ["Guests", inquiry.expectedGuests ? String(inquiry.expectedGuests) : null],
    ["Date flexibility", inquiry.dateFlexibility],
    ["Venue", venueLine(inquiry)],
    ["Budget", inquiry.budgetRange],
    ["Reply", inquiry.replyPriority],
  ];
  return lines.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}
