import { z } from "zod";
import {
  answerInquiryQuestionsSchema,
  askInquiryClientSchema,
  inquiryInfoRequestSchema,
  publicInquiryQuestionsSchema,
} from "../schemas/inquiry-info-requests.js";
import { defineRoute } from "./define-route.js";

export const inquiryInfoRequestRoutes = {
  ask: defineRoute({
    method: "POST", path: "inquiries/:inquiryId/info-requests", roles: ["pmcm"],
    body: askInquiryClientSchema,
    response: inquiryInfoRequestSchema,
    status: 201,
  }),
  list: defineRoute({
    method: "GET", path: "inquiries/:inquiryId/info-requests", roles: ["pmcm"],
    response: z.array(inquiryInfoRequestSchema),
  }),
  cancel: defineRoute({
    method: "POST", path: "inquiries/:inquiryId/info-requests/:requestId/cancel", roles: ["pmcm"],
    response: inquiryInfoRequestSchema,
  }),
  questions: defineRoute({
    method: "GET", path: "public-inquiries/questions/:token", roles: ["client"],
    response: publicInquiryQuestionsSchema,
  }),
  answer: defineRoute({
    method: "POST", path: "public-inquiries/questions/:token/answers", roles: ["client"],
    body: answerInquiryQuestionsSchema,
    response: publicInquiryQuestionsSchema,
  }),
};
