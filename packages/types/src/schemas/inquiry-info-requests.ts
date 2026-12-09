import { z } from "zod";
import { INQUIRY_CORRECTABLE_FIELDS, INQUIRY_FIELD_LABELS, inquiryFieldValueError } from "./inquiry-details.js";

export const INQUIRY_ASKABLE_FIELDS = ["eventDate", "expectedGuests", "phone", "venueCity", "venueStatus", "dateFlexibility", "budgetRange"] as const satisfies readonly (typeof INQUIRY_CORRECTABLE_FIELDS)[number][];
export type InquiryAskableField = (typeof INQUIRY_ASKABLE_FIELDS)[number];

export const INQUIRY_QUESTION_LABELS: Record<InquiryAskableField, string> = {
  eventDate: "The event date",
  expectedGuests: "How many guests you expect",
  phone: "A phone number PMCM can call",
  venueCity: "The venue or city",
  venueStatus: "Whether the venue is booked",
  dateFlexibility: "How fixed the date is",
  budgetRange: "Your budget range",
};

export const INQUIRY_INFO_REQUEST_REMINDER_HOURS = 48;
export const INQUIRY_INFO_REQUEST_EXPIRY_DAYS = 14;
export const INQUIRY_INFO_REQUEST_STATUSES = ["open", "answered", "cancelled", "expired"] as const;
export type InquiryInfoRequestStatus = (typeof INQUIRY_INFO_REQUEST_STATUSES)[number];

const askableFieldSchema = z.enum(INQUIRY_ASKABLE_FIELDS);

export const askInquiryClientSchema = z.object({
  fields: z.array(askableFieldSchema).max(INQUIRY_ASKABLE_FIELDS.length).default([]),
  note: z.string().trim().max(1_000).default(""),
}).strict().refine((input) => input.fields.length > 0 || input.note.length > 0, { message: "Choose what to ask or write a question", path: ["fields"] });
export type AskInquiryClientInput = z.input<typeof askInquiryClientSchema>;

export const inquiryInfoRequestSchema = z.object({
  id: z.string(),
  inquiryId: z.string(),
  fields: z.array(askableFieldSchema),
  note: z.string(),
  status: z.enum(INQUIRY_INFO_REQUEST_STATUSES),
  askedBy: z.string(),
  askedAt: z.string(),
  remindedAt: z.string().nullable(),
  answeredAt: z.string().nullable(),
  answerMessage: z.string(),
  expiresAt: z.string(),
});
export type PrismInquiryInfoRequest = z.infer<typeof inquiryInfoRequestSchema>;

export const publicInquiryQuestionsSchema = z.object({
  eventName: z.string(),
  clientName: z.string(),
  askedBy: z.string(),
  note: z.string(),
  fields: z.array(askableFieldSchema),
  current: z.record(z.string(), z.string()),
  status: z.enum(INQUIRY_INFO_REQUEST_STATUSES),
  expiresAt: z.string(),
});
export type PrismPublicInquiryQuestions = z.infer<typeof publicInquiryQuestionsSchema>;

export const answerInquiryQuestionsSchema = z.object({
  answers: z.partialRecord(askableFieldSchema, z.string().trim().max(200)).default({}),
  message: z.string().trim().max(2_000).default(""),
}).strict().superRefine((input, ctx) => {
  const given = Object.entries(input.answers).filter(([, value]) => value);
  if (given.length === 0 && !input.message) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers"], message: "Answer at least one question or write a message" });
  for (const [field, value] of given) {
    const error = inquiryFieldValueError(field as InquiryAskableField, value ?? "");
    if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["answers", field], message: error });
  }
});
export type AnswerInquiryQuestionsInput = z.input<typeof answerInquiryQuestionsSchema>;

export function inquiryQuestionList(fields: readonly InquiryAskableField[]): string {
  return fields.map((field) => INQUIRY_FIELD_LABELS[field].toLowerCase()).join(", ");
}
