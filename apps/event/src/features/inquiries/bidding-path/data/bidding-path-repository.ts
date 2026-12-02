import type { SetInquiryIntakePathInput } from "@prism/types";
import { eventApi } from "@/lib/prism-api";

export const biddingPathRepository = {
  set: (inquiryId: string, input: SetInquiryIntakePathInput) => eventApi.inquiries.setIntakePath(inquiryId, input),
  workspace: (inquiryId: string) => eventApi.inquiries.createPreConformeWorkspace(inquiryId),
};
