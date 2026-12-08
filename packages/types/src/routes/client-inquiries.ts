import { clientInquiriesResponseSchema } from "../schemas/client-inquiries.js";
import { defineRoute } from "./define-route.js";

export const clientInquiryRoutes = {
  mine: defineRoute({
    method: "GET", path: "client/inquiries", roles: ["client"],
    response: clientInquiriesResponseSchema,
  }),
};
