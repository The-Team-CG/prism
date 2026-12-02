import type { PrismStatementOfAccountLine } from "@prism/types";

type Format = (amount: number) => string;

export function statementLineLabel(line: PrismStatementOfAccountLine): string {
  if (line.kind === "refund") return "Refund";
  if (line.kind === "credit") return "Credit";
  return line.reversed ? "Payment (reversed)" : "Payment";
}

export function statementLineAmount(line: PrismStatementOfAccountLine, format: Format): string {
  if (line.reversed) return format(line.amount);
  return line.kind === "refund" ? `−${format(line.amount)}` : `+${format(line.amount)}`;
}
