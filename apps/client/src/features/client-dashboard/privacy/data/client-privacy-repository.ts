import type { PrismCurrentUser, PrismOwnPrivacyDownload, PrismOwnPrivacyRequest, SubmitOwnPrivacyRequestInput } from "@prism/types";
import { defineResource } from "@prism/portal-query";
import { clientApi } from "@/lib/prism-api";

export type ClientPrivacyNotice = PrismCurrentUser["privacyNotice"];

export const clientPrivacyRequestRepository = {
  list(): Promise<PrismOwnPrivacyRequest[]> {
    return clientApi.privacy.listOwnRequests();
  },
  submit(input: SubmitOwnPrivacyRequestInput): Promise<PrismOwnPrivacyRequest> {
    return clientApi.privacy.submitOwnRequest(input);
  },
  download(password: string): Promise<PrismOwnPrivacyDownload> {
    return clientApi.privacy.downloadOwnData({ password });
  },
  cancel(requestId: string): Promise<PrismOwnPrivacyRequest> {
    return clientApi.privacy.cancelOwnRequest(requestId);
  },
  async notice(): Promise<ClientPrivacyNotice> {
    return (await clientApi.auth.me()).privacyNotice;
  },
};

export const clientOwnPrivacyRequestsResource = defineResource<void, PrismOwnPrivacyRequest[]>({
  name: "client.own-privacy-requests",
  fetch: () => clientPrivacyRequestRepository.list(),
});

export const clientPrivacyNoticeResource = defineResource<void, ClientPrivacyNotice>({
  name: "client.privacy-notice",
  fetch: () => clientPrivacyRequestRepository.notice(),
});
