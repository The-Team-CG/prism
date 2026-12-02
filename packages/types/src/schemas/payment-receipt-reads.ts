import { z } from "zod";
import { paymentReceiptStatusSchema } from "./payment-receipt-inputs.js";


export const paymentReceiptAllocationSchema = z.object({
  id: z.string(),
  eventId: z.string(),
  milestoneId: z.string(),
  milestoneLabel: z.string().nullable(),
  amount: z.number(),
  reversed: z.boolean(),
  reversalId: z.string().nullable(),
  reversalReason: z.string().nullable(),
  recordedAt: z.string(),
});
export type PrismPaymentReceiptAllocation = z.infer<typeof paymentReceiptAllocationSchema>;

export const paymentRefundSchema = z.object({
  id: z.string(),
  amount: z.number(),
  refundedDate: z.string(),
  method: z.string(),
  referenceNumber: z.string(),
  reason: z.string(),
  recordedBy: z.string(),
  recordedAt: z.string(),
});
export type PrismPaymentRefund = z.infer<typeof paymentRefundSchema>;

export const paymentReceiptEvidenceSchema = z.object({
  objectId: z.string(),
  fileName: z.string(),
  contentType: z.string(),
  byteSize: z.number(),
});
export type PrismPaymentReceiptEvidence = z.infer<typeof paymentReceiptEvidenceSchema>;

export const paymentReceiptSchema = z.object({
  id: z.string(),
  amount: z.number(),
  receivedDate: z.string(),
  method: z.string(),
  referenceNumber: z.string(),
  payerName: z.string(),
  eventId: z.string().nullable(),
  notes: z.string(),
  status: paymentReceiptStatusSchema,
  source: z.enum(["pmcm", "client"]),
  intendedMilestoneId: z.string().nullable(),
  intendedMilestoneLabel: z.string().nullable(),
  legacy: z.boolean(),
  evidenceObjectId: z.string().nullable(),
  evidence: paymentReceiptEvidenceSchema.nullable(),
  verifiedAt: z.string().nullable(),
  verifiedBy: z.string().nullable(),
  verificationNotes: z.string().nullable(),
  rejectionReason: z.string().nullable(),
  reversalReason: z.string().nullable(),
  possibleDuplicateOfId: z.string().nullable(),
  applied: z.number(),
  refunded: z.number(),
  unapplied: z.number(),
  allocations: z.array(paymentReceiptAllocationSchema),
  refunds: z.array(paymentRefundSchema),
  recordedBy: z.string(),
  recordedAt: z.string(),
});
export type PrismPaymentReceipt = z.infer<typeof paymentReceiptSchema>;

export const paymentAllocationTargetSchema = z.object({
  milestoneId: z.string(),
  eventId: z.string(),
  eventName: z.string(),
  label: z.string(),
  amount: z.number(),
  remainingBalance: z.number(),
  dueDate: z.string(),
  status: z.string(),
});
export type PrismPaymentAllocationTarget = z.infer<typeof paymentAllocationTargetSchema>;
