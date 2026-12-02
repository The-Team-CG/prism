import type { DownloadOwnPrivacyDataInput, PrismNotificationPreferences, PrismOwnPrivacyDownload, PrismOwnPrivacyRequest, PrismViberLink, SubmitOwnPrivacyRequestInput, UpdateNotificationPreferencesInput } from "@prism/types";

export interface EventOpsNotificationPreferencesContract {
  notificationPreferences: {
    inbox(limit?: number): Promise<import('@prism/types').PrismNotificationInbox>;
    unreadCount(): Promise<{ unread: number }>;
    markAllNoticesRead(): Promise<{ marked: number }>;
    markNoticeRead(id: string, input: import('@prism/types').AcknowledgeNotificationReceiptInput): Promise<{ id: string; readAt: string }>;
    acknowledgeReceipt(id: string, input: import('@prism/types').AcknowledgeNotificationReceiptInput): Promise<{ id: string; acknowledged: true }>;
    mine(): Promise<PrismNotificationPreferences>;
    setViberEnabled(input: UpdateNotificationPreferencesInput): Promise<PrismNotificationPreferences>;
    startViberLink(): Promise<PrismViberLink>;
    unlinkViber(): Promise<PrismNotificationPreferences>;
  };
}

export interface EventOpsPrivacyContract {
  privacy: {
    submitOwnRequest(input: SubmitOwnPrivacyRequestInput): Promise<PrismOwnPrivacyRequest>;
    listOwnRequests(): Promise<PrismOwnPrivacyRequest[]>;
    cancelOwnRequest(requestId: string): Promise<PrismOwnPrivacyRequest>;
    downloadOwnData(input: DownloadOwnPrivacyDataInput): Promise<PrismOwnPrivacyDownload>;
  };
}
