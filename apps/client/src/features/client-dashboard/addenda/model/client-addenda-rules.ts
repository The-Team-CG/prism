import type { PrismAddendum, PrismAddendumConformeDocument, PrismConformeSignature, PrismPostEventAddendum } from "@prism/types";
import { money } from "../../workspace/model/client-dashboard-view-rules";

/** "+₱48,000" or "−₱5,000": an addendum's change to the contract amount, signed. */
export function addendumSignedAmount(financialDelta: number) {
  return financialDelta < 0 ? `−${money.format(-financialDelta)}` : `+${money.format(financialDelta)}`;
}

/** One addendum as the client reads and signs it: a change after the conforme, or the post-event charges. */
export interface ClientAddendum {
  id: string;
  kind: "change" | "post_event";
  versionNumber: number;
  title: string;
  issuedAt: string;
  /** The document to read; null for a change addendum PMCM has not sent yet. */
  document: PrismAddendumConformeDocument | null;
  documentSha256: string | null;
  signatures: PrismConformeSignature[];
  awaitsClient: boolean;
  status: string;
  /** What it changes in pesos: a change addendum's effect on the contract, or the post-event charges; null when nothing is billed. */
  amount: number | null;
}

/** Where a change addendum stands for the client: PMCM signs and sends it, the client's signature makes it effective. */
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

/** Change addenda and post-event addenda in one list, newest first. */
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
