import type { PrismBillingSource, PrismBillingStatement } from "@prism/types";

/** One statement the client receives, as the Billing page lists it. */
export type EventStatementRow = {
  statement: PrismBillingStatement;
  /** Where the amount comes from: "From the signed conforme · proposal v1 (Option B)". */
  from: string | null;
  sent: boolean;
};

const live = (statement: PrismBillingStatement) => statement.status !== "superseded";

/** "Signed conforme · proposal v1" → "From the signed conforme · proposal v1"; "Post-event addendum CF-1" → "From post-event addendum CF-1". */
function fromLine(source: PrismBillingSource | undefined) {
  if (!source) return null;
  const label = source.sourceLabel.trim();
  if (/^signed conforme/i.test(label)) return `From the ${label.charAt(0).toLocaleLowerCase("en-US")}${label.slice(1)}`;
  return `From ${label.charAt(0).toLocaleLowerCase("en-US")}${label.slice(1)}`;
}

/** The event's statements, oldest first, each with what it bills from and whether the client has it. */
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

/** "2 statements · 1 not sent", for the top of the page. */
export function statementsHeadline(rows: EventStatementRow[]): string {
  const unsent = rows.filter((row) => !row.sent).length;
  const count = `${rows.length} statement${rows.length === 1 ? "" : "s"}`;
  return unsent ? `${count} · ${unsent} not sent` : count;
}

/** Sources with nothing issued from them yet: a draft to approve, or an approved one waiting for its statement. */
export function sourcesWaitingToBill(sources: PrismBillingSource[], statements: PrismBillingStatement[]): PrismBillingSource[] {
  const billed = new Set(statements.filter(live).map((statement) => statement.sourceId).filter(Boolean));
  return sources.filter((source) => !billed.has(source.id));
}
