export type {
  PrismSupplier,
  PrismSupplierApplication,
  PrismSupplierApplicationStatusResult,
  PrismSupplierCertification,
  PrismSupplierQuote,
  PrismSupplierQuoteRequest,
  PrismSupplierReadinessBoard,
  PrismSupplierWorkspace,
  SubmitSupplierQuoteInput as SubmitQuoteInput,
} from "@prism/types";

import { createEventOpsClient, createSupplierClient, enablePrismSessionCookies, prismRequest } from "@prism/api-client";
import { PRISM_SESSION_STORAGE_KEYS, clearPrismSession, privacyNoticePath } from "@prism/types";
import { portalAppPath, portalHref } from "@prism/ui/portal-path";

import type {
  CommunicationInboxQuery,
  PrismPublicSupplierCategory,
  PrismAuthenticatedSession,
  PrismSupplierApplication,
  PrismSupplierApplicationStatusResult,
  PrismSupplierReadinessBoard,
  PrismSupplierWorkspace,
  CreateSupplierApplicationInput,
  SupplierApplicationStatusQuery,
  SubmitSupplierQuoteInput,
  SupplierWithdrawalInput,
} from "@prism/types";

enablePrismSessionCookies();

export type { CreateSupplierApplicationInput, SupplierApplicationStatusQuery } from "@prism/types";

export type SupplierWorkspace = PrismSupplierWorkspace;

function expireSupplierSession() {
  if (typeof window === "undefined") return;
  clearPrismSession(PRISM_SESSION_STORAGE_KEYS.supplier);
  if (window.location.pathname.endsWith("/sign-in")) return;
  const next = `${portalAppPath(window.location.pathname)}${window.location.search}`;
  window.location.assign(portalHref(`/sign-in?next=${encodeURIComponent(next)}`));
}

function showSupplierPrivacyNotice() {
  if (typeof window === "undefined") return;
  const appPath = portalAppPath(window.location.pathname);
  if (appPath === "/privacy") return;
  window.location.assign(portalHref(privacyNoticePath(`${appPath}${window.location.search}`)));
}

export const eventOpsClient = createEventOpsClient({
  onUnauthorized: expireSupplierSession,
  onPrivacyNoticeRequired: showSupplierPrivacyNotice,
});

export const supplierRoutesApi = createSupplierClient({
  onUnauthorized: expireSupplierSession,
  onPrivacyNoticeRequired: showSupplierPrivacyNotice,
});

export const supplierApi = eventOpsClient;

export const prismApi = {
  logout: (): Promise<void> =>
    prismRequest<void>("/auth/logout", {
      method: "POST",
      onUnauthorized: () => undefined,
    }),
  supplierWorkspace: () => eventOpsClient.supplierWorkspace.detail(),
  supplierReadinessBoard: (): Promise<PrismSupplierReadinessBoard> =>
    eventOpsClient.supplierWorkspace.readinessBoard(),
  confirmAssignment: (requestId: string) =>
    eventOpsClient.supplierWorkspace.confirmAssignment(requestId),
  withdrawFromBooking: (requestId: string, input: SupplierWithdrawalInput) =>
    eventOpsClient.supplierWorkspace.withdraw(requestId, input),
  confirmReadiness: (requestId: string, notes: string) =>
    eventOpsClient.supplierWorkspace.confirmReadiness(requestId, { notes }),
  createSupplierApplication: (input: CreateSupplierApplicationInput): Promise<PrismSupplierApplication> =>
    eventOpsClient.supplierApplications.create(input),
  getSupplierApplicationStatus: (
    input: SupplierApplicationStatusQuery,
    signal?: AbortSignal,
  ): Promise<PrismSupplierApplicationStatusResult> =>
    eventOpsClient.supplierApplications.getStatus(input, { signal }),
  fileRequirements: (eventId: string, _session: PrismAuthenticatedSession) =>
    eventOpsClient.events.fileRequirements(eventId),
  listSupplierCategories: (): Promise<PrismPublicSupplierCategory[]> =>
    eventOpsClient.supplierApplications.listCategories(),
  communicationInbox: (_session: PrismAuthenticatedSession, query?: Partial<CommunicationInboxQuery>) =>
    eventOpsClient.communication.listInbox(query),
  communicationThread: (threadId: string, _session: PrismAuthenticatedSession) =>
    eventOpsClient.communication.getThread(threadId),
  communicationUnreadCount: (_session: PrismAuthenticatedSession) =>
    eventOpsClient.communication.unreadCount({}),
  createCommunicationThread: (eventId: string, subject: string, _session: PrismAuthenticatedSession) =>
    eventOpsClient.communication.createThread({ eventId, subject }),
  sendCommunicationMessage: (threadId: string, body: string, idempotencyKey: string, _session: PrismAuthenticatedSession, attachmentObjectIds: string[] = []) =>
    eventOpsClient.communication.sendMessage(threadId, { body, attachmentObjectIds, idempotencyKey }),
  communicationMessages: (threadId: string, cursor: string | undefined, limit: number | undefined, _session: PrismAuthenticatedSession) =>
    eventOpsClient.communication.listMessages(threadId, { cursor, limit }),
  markCommunicationThreadRead: (threadId: string, _session: PrismAuthenticatedSession) =>
    eventOpsClient.communication.markThreadRead(threadId),
};
