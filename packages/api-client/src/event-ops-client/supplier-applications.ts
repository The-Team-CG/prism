import type {
  PrismAccountInvitationOutcome,
  PrismPublicSupplierCategory,
  PrismSupplierApplication,
  PrismSupplierApplicationStatusResult,
} from "@prism/types";
import { prismRequest, toQueryString } from "../http";
import type { EventOpsClient, EventOpsClientOptions } from "./contracts";
import { withBase } from "./shared";

export function createSupplierApplicationsClient(
  options: EventOpsClientOptions,
): Pick<EventOpsClient, "supplierApplications"> {
  return {
    supplierApplications: {
      create: (input) =>
        prismRequest<PrismSupplierApplication>(
          "/supplier-applications",
          withBase(options, { method: "POST", body: input }),
        ),
      getStatus: (input, init = {}) =>
        prismRequest<PrismSupplierApplicationStatusResult>(
          `/supplier-applications/status?${toQueryString(input)}`,
          withBase(options, { ...init, cache: "no-store" }),
        ),
      listCategories: () =>
        prismRequest<PrismPublicSupplierCategory[]>(
          "/supplier-applications/categories",
          withBase(options),
        ),
      listInbox: () =>
        prismRequest<PrismSupplierApplication[]>(
          "/supplier-applications/inbox",
          withBase(options),
        ),
      review: (applicationId, input) =>
        prismRequest<PrismSupplierApplication>(
          `/supplier-applications/${applicationId}/review`,
          withBase(options, { method: "PATCH", body: input }),
        ),
      resendAccountInvitation: (applicationId) =>
        prismRequest<PrismAccountInvitationOutcome>(
          `/supplier-applications/${encodeURIComponent(applicationId)}/account-invitation/resend`,
          withBase(options, { method: "POST" }),
        ),
    },
  };
}
