import type { PrismCurrentUser, PrismOwnPrivacyDownload, PrismOwnPrivacyRequest, SubmitOwnPrivacyRequestInput } from "@prism/types";
import { defineResource } from "@prism/portal-query";
import { supplierApi } from "@/lib/prism-api";

export type SupplierPrivacyNotice = PrismCurrentUser["privacyNotice"];

export const supplierPrivacyRequestRepository = {
  list(): Promise<PrismOwnPrivacyRequest[]> {
    return supplierApi.privacy.listOwnRequests();
  },
  submit(input: SubmitOwnPrivacyRequestInput): Promise<PrismOwnPrivacyRequest> {
    return supplierApi.privacy.submitOwnRequest(input);
  },
  download(password: string): Promise<PrismOwnPrivacyDownload> {
    return supplierApi.privacy.downloadOwnData({ password });
  },
  cancel(requestId: string): Promise<PrismOwnPrivacyRequest> {
    return supplierApi.privacy.cancelOwnRequest(requestId);
  },
  async notice(): Promise<SupplierPrivacyNotice> {
    return (await supplierApi.auth.me()).privacyNotice;
  },
};

export const supplierOwnPrivacyRequestsResource = defineResource<void, PrismOwnPrivacyRequest[]>({
  name: "supplier.own-privacy-requests",
  fetch: () => supplierPrivacyRequestRepository.list(),
});

export const supplierPrivacyNoticeResource = defineResource<void, SupplierPrivacyNotice>({
  name: "supplier.privacy-notice",
  fetch: () => supplierPrivacyRequestRepository.notice(),
});
