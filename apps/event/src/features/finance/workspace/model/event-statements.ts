import type { PrismBillingSource, PrismBillingStatement } from "@prism/types";

export type EventStatementRow = {
  statement: PrismBillingStatement;
  from: string | null;
  sent: boolean;
};

const live = (statement: PrismBillingStatement) => statement.status !== "superseded";

function fromLine(source: PrismBillingSource | undefined) {
  if (!source) return null;
  const label = source.sourceLabel.trim();
  if (/^signed conforme/i.test(label)) return `From the ${label.charAt(0).toLocaleLowerCase("en-US")}${label.slice(1)}`;
  return `From ${label.charAt(0).toLocaleLowerCase("en-US")}${label.slice(1)}`;
}

export function eventStatementRows(statements: PrismBillingStatement[], sources: PrismBillingSource[], eventId: string): EventStatementRow[] {
  const sourceById = new Map(sources.map((source) => [source.id, source]));
  return statements
    .filter((statement) => statement.eventId === eventId && live(statement))
    .sort((left, right) => left.generatedAt.localeCompare(right.generatedAt) || left.number.localeCompare(right.number))
    .map((statement) => ({
      statement,
      from: fromLine(statement.sourceId ? sourceById.get(statement.sourceId) : undefined),
      sent: Boolean(statement.sentAt),
    }));
}

export function statementsHeadline(rows: EventStatementRow[]): string {
  const unsent = rows.filter((row) => !row.sent).length;
  const count = `${rows.length} statement${rows.length === 1 ? "" : "s"}`;
  return unsent ? `${count} · ${unsent} not sent` : count;
}

export function sourcesWaitingToBill(sources: PrismBillingSource[], statements: PrismBillingStatement[]): PrismBillingSource[] {
  const billed = new Set(statements.filter(live).map((statement) => statement.sourceId).filter(Boolean));
  return sources.filter((source) => !billed.has(source.id));
}
