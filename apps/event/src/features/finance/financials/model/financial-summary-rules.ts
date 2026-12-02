import type { PrismEventFinancialSummary } from "@prism/types";

type StatTone = "neutral" | "attention" | "urgent";

export function signedAmount(value: number, format: (amount: number) => string): string {
  if (value === 0) return format(0);
  return `${value > 0 ? "+" : "−"}${format(Math.abs(value))}`;
}

export function marginTone(value: number | null): StatTone {
  return value !== null && value < 0 ? "urgent" : "neutral";
}

export function marginBasisLabel(basis: PrismEventFinancialSummary["margin"]["basis"]): string {
  if (basis === "statement") return "Billing statement less committed supplier cost";
  if (basis === "estimate") return "Proposal estimate less committed supplier cost (no statement yet)";
  return "No price yet";
}

export function receivedTrustDetail(collections: PrismEventFinancialSummary["collections"], format: (amount: number) => string): string {
  if (collections.received === 0) return "Nothing received yet";
  if (collections.unverifiedReceived === 0) return "All verified against a statement";
  return `${format(collections.unverifiedReceived)} not yet verified`;
}

export function overdueDetail(collections: PrismEventFinancialSummary["collections"], format: (amount: number) => string): string | undefined {
  return collections.overdue > 0 ? `${format(collections.overdue)} past due` : undefined;
}

export function categoriesOverEstimate(summary: PrismEventFinancialSummary): string[] {
  return summary.categories.filter((line) => line.expectedMargin < 0).map((line) => line.category);
}
