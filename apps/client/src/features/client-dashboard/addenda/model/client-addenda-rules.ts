import type { PrismAddendum, PrismAddendumConformeDocument, PrismConformeSignature, PrismPostEventAddendum } from "@prism/types";
import { money } from "../../workspace/model/client-dashboard-view-rules";

export function addendumSignedAmount(financialDelta: number) {
  return financialDelta < 0 ? `−${money.format(-financialDelta)}` : `+${money.format(financialDelta)}`;
}

export interface ClientAddendum {
  id: string;
  kind: "change" | "post_event";
  versionNumber: number;
  title: string;
  issuedAt: string;
  document: PrismAddendumConformeDocument | null;
  documentSha256: string | null;
  signatures: PrismConformeSignature[];
  awaitsClient: boolean;
  status: string;
  amount: number | null;
}

export function changeAddendumStatus(addendum: Pick<PrismAddendum, "status" | "withdrawalReason" | "conforme">) {
  if (addendum.status === "withdrawn") return addendum.withdrawalReason ? `Withdrawn by PMCM: ${addendum.withdrawalReason}` : "Withdrawn by PMCM";
  if (addendum.status === "effective") return "Signed. The billing reflects this change.";
  if (addendum.conforme?.status === "awaiting_client") return "PMCM has signed it. Your signature completes it.";
  return "PMCM is preparing it for your signature.";
}

export function postEventAddendumStatus(addendum: Pick<PrismPostEventAddendum, "status" | "statementId">) {
  if (addendum.status === "awaiting_client") return "PMCM has signed it. Your signature completes it and issues the statement.";
  if (addendum.status === "withdrawn") return "Replaced by a newer version.";
  return addendum.statementId ? "Signed. The supplementary statement is in Billing." : "Signed.";
}

export function clientAddenda(change: readonly PrismAddendum[], postEvent: readonly PrismPostEventAddendum[]): ClientAddendum[] {
  return [
    ...change.map((addendum): ClientAddendum => ({
      id: addendum.id, kind: "change", versionNumber: addendum.versionNumber, title: addendum.title, issuedAt: addendum.issuedAt,
      document: addendum.conforme?.document ?? null, documentSha256: addendum.conforme?.documentSha256 ?? null,
      signatures: addendum.conforme?.signatures ?? [], awaitsClient: addendum.status !== "withdrawn" && addendum.conforme?.status === "awaiting_client",
      status: changeAddendumStatus(addendum), amount: addendum.financialDelta || null,
    })),
    ...postEvent.map((addendum): ClientAddendum => ({
      id: addendum.id, kind: "post_event", versionNumber: addendum.versionNumber, title: "Post-event charges", issuedAt: addendum.createdAt,
      document: addendum.document, documentSha256: addendum.documentSha256, signatures: addendum.signatures,
      awaitsClient: addendum.status === "awaiting_client", status: postEventAddendumStatus(addendum), amount: addendum.document.total || null,
    })),
  ].sort((left, right) => right.issuedAt.localeCompare(left.issuedAt));
}
