import type { AskInquiryClientInput } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const inquiryInfoRequestsRepository = {
  list: (inquiryId: string) => pmcmApi.inquiryInfoRequests.list({ params: { inquiryId } }),
  ask: (inquiryId: string, input: AskInquiryClientInput) => pmcmApi.inquiryInfoRequests.ask({ params: { inquiryId }, body: input }),
  cancel: (inquiryId: string, requestId: string) => pmcmApi.inquiryInfoRequests.cancel({ params: { inquiryId, requestId } }),
};
