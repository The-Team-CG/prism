import { z } from "zod";

export const CLIENT_INQUIRY_STATES = ["waiting", "accepted", "not_accepted"] as const;
export const clientInquiryStateSchema = z.enum(CLIENT_INQUIRY_STATES);
export type PrismClientInquiryState = z.infer<typeof clientInquiryStateSchema>;

export const clientInquirySchema = z.object({
  id: z.string(),
  eventName: z.string(),
  eventDate: z.string(),
  sentAt: z.string(),
  state: clientInquiryStateSchema,
  decidedAt: z.string().nullable(),
  declineNote: z.string().nullable(),
  eventId: z.string().nullable(),
});
export type PrismClientInquiry = z.infer<typeof clientInquirySchema>;

export const clientInquiriesResponseSchema = z.object({ inquiries: z.array(clientInquirySchema) });
export type PrismClientInquiriesResponse = z.infer<typeof clientInquiriesResponseSchema>;
