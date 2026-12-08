import type { CorrectInquiryDetailInput } from "@prism/types";
import { pmcmApi } from "@/lib/prism-api";

export const inquiryDetailCorrectionsRepository = {
  history: (inquiryId: string) => pmcmApi.inquiryDetails.history({ params: { inquiryId } }),
  correct: (inquiryId: string, input: CorrectInquiryDetailInput) => pmcmApi.inquiryDetails.correct({ params: { inquiryId }, body: input }),
};
