import type {
  ConformeApproverInput,
  CreateAdditionalBillingInput,
  CreateBillingDisputeInput,
  RequestBillingCorrectionInput,
  ResolveBillingCorrectionInput,
  ResolveBillingDisputeInput,
  WaiveAdditionalBillingInput,
} from "@prism/types";
import { resolvePrismApiBaseUrl } from "@prism/api-client";
import { eventApi, pmcmApi } from "@/lib/prism-api";

export const billingAdjustmentRepository = {
  loadBilling: () => eventApi.billing.list(),
  createDispute: (eventId: string, input: CreateBillingDisputeInput) => eventApi.commercial.createBillingDispute(eventId, input),
  resolveDispute: (eventId: string, disputeId: string, input: ResolveBillingDisputeInput) =>
    eventApi.commercial.resolveBillingDispute(eventId, disputeId, input),
  createCorrection: (eventId: string, input: RequestBillingCorrectionInput) => eventApi.commercial.requestBillingCorrection(eventId, input),
  resolveCorrection: (eventId: string, correctionId: string, input: ResolveBillingCorrectionInput) =>
    eventApi.commercial.resolveBillingCorrection(eventId, correctionId, input),
  createAdditionalBilling: (eventId: string, input: CreateAdditionalBillingInput) => eventApi.commercial.createAdditionalBilling(eventId, input),
  waiveAdditionalBilling: (eventId: string, additionalBillingId: string, input: WaiveAdditionalBillingInput) =>
    eventApi.commercial.waiveAdditionalBilling(eventId, additionalBillingId, input),
  postEventAddendumPdfUrl: (eventId: string, addendumId: string) =>
    `${resolvePrismApiBaseUrl()}/events/${encodeURIComponent(eventId)}/post-event-addenda/${encodeURIComponent(addendumId)}/pdf`,
  postEventAddenda: async (eventId: string) => (await pmcmApi.postEventAddenda.list({ params: { eventId } })).addenda,
  /** UAT CON-4: PMCM signs the open charges and waivers as one post-event addendum and sends it to the client. */
  sendPostEventAddendum: (eventId: string, approver: ConformeApproverInput) => pmcmApi.postEventAddenda.prepare({ params: { eventId }, body: { approver } }),
};

export type BillingAdjustmentWriter = typeof billingAdjustmentRepository;
