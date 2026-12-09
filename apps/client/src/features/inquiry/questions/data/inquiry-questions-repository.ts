import type { AnswerInquiryQuestionsInput } from "@prism/types";
import { clientRoutesApi } from "@/lib/prism-api";

export const inquiryQuestionsRepository = {
  get: (token: string) => clientRoutesApi.inquiryQuestions.questions({ params: { token } }),
  answer: (token: string, input: AnswerInquiryQuestionsInput) => clientRoutesApi.inquiryQuestions.answer({ params: { token }, body: input }),
};
