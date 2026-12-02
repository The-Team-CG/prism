import { getStorageObjectDownload } from "@prism/api-client";
import { defineResource } from "@prism/portal-query";
import { eventApi, storedEventAccessToken } from "@/lib/prism-api";

export const eventStatementOfAccount = defineResource({
  name: "finance.event-statement-of-account",
  staleMs: 10_000,
  fetch: (eventId: string, signal) => eventApi.events.statementOfAccount(eventId, { signal }),
});

export function downloadStatementPdf(storageObjectId: string) {
  return getStorageObjectDownload(storageObjectId, { authToken: storedEventAccessToken() });
}

export function remindClientPayment(eventId: string, milestoneId: string) {
  return eventApi.commercial.remindClientPayment(eventId, milestoneId);
}

export const paymentHistory = defineResource({
  name: "finance.payment-history",
  staleMs: 10_000,
  fetch: ({ eventId, milestoneId }: { eventId: string; milestoneId: string }, signal) => eventApi.commercial.paymentHistory(eventId, milestoneId, { signal }),
});
