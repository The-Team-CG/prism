import { formatPortalDate } from "@prism/ui/format-date";
import type { PrismAdditionalBilling, PrismBillingCorrection, PrismBillingSource, PrismBillingStatement, PrismPostEventAddendum } from "@prism/types";

export function requiresSecondApprover(correction: Pick<PrismBillingCorrection, "severity">): boolean {
  return correction.severity === "amount_discrepancy";
}

export function blankReasonError(reason: string, fieldLabel: string): string | null {
  return reason.trim() ? null : `${fieldLabel} is required.`;
}

export function disputeAmountError(amount: number, statement?: Pick<PrismBillingStatement, "totalAmount">): string | null {
  if (!Number.isInteger(amount) || amount <= 0) return "Disputed amount must be a whole number greater than zero.";
  if (statement && amount > statement.totalAmount) return "Disputed amount cannot exceed the statement total.";
  return null;
}

export function paymentWithinBalanceError(amount: number, remainingBalance: number): string | null {
  if (!Number.isInteger(amount) || amount <= 0) return "Payment amount must be a whole number greater than zero.";
  if (amount > remainingBalance) return "Payment amount cannot exceed the remaining milestone balance.";
  return null;
}

export function isOwnBillingCorrectionRequest(
  correction: Pick<PrismBillingCorrection, "requestedBy" | "requestedById">,
  viewer: { id: string; name: string },
): boolean {
  if (correction.requestedById) return correction.requestedById === viewer.id;
  return correction.requestedBy.trim() === viewer.name.trim();
}

export function approvedBillingSources<T extends Pick<PrismBillingSource, "status">>(sources: readonly T[]): T[] {
  return sources.filter((source) => source.status === "approved");
}

export function openPostEventCharges(charges: readonly PrismAdditionalBilling[]): PrismAdditionalBilling[] {
  return charges.filter((charge) => !charge.addendumId && (charge.status === "pending" || charge.status === "waived"));
}

export function chargeStatusLabel(charge: PrismAdditionalBilling, addenda: readonly PrismPostEventAddendum[]): string {
  const addendum = addenda.find((item) => item.id === charge.addendumId);
  const on = addendum ? ` on ${addendum.document.number}` : "";
  if (charge.status === "billed") return `Billed${on}`;
  if (charge.status === "waived") return `Waived${on}`;
  return addendum ? `Waiting for the client's signature${on}` : "Goes on the next post-event addendum";
}

export function postEventAddendumStatusLabel(addendum: PrismPostEventAddendum, statements: readonly PrismBillingStatement[] = []): string {
  if (addendum.status === "withdrawn") return "Replaced by a newer version";
  if (addendum.status === "awaiting_client") return `Sent for the client's signature ${formatPortalDate(addendum.createdAt)}`;
  const signed = `Signed by the client${addendum.completedAt ? ` ${formatPortalDate(addendum.completedAt)}` : ""}`;
  const statement = addendum.statementId ? statements.find((item) => item.id === addendum.statementId) : undefined;
  if (statement) return `${signed} · billed on ${statement.number}, ${statement.sentAt ? `sent ${formatPortalDate(statement.sentAt)}` : "not sent yet"}`;
  if (addendum.statementId) return `${signed} · statement issued`;
  return addendum.document.total > 0 ? `${signed} · issuing the statement` : `${signed} · nothing to bill`;
}
