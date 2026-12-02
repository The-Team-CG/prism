import { defineResource } from "@prism/portal-query";
import { clientApi } from "@/lib/prism-api";

export const clientStatementOfAccount = defineResource({
  name: "client.statement-of-account",
  staleMs: 15_000,
  fetch: (eventId: string, signal) => clientApi.events.statementOfAccount(eventId, { signal }),
});

export const clientStatementsOfAccount = defineResource({
  name: "client.statements-of-account",
  staleMs: 15_000,
  fetch: (eventIds: string, signal) =>
    Promise.all(eventIds.split(",").filter(Boolean).map((eventId) => clientApi.events.statementOfAccount(eventId, { signal }))),
});

export function statementsKey(eventIds: string[]): string {
  return [...eventIds].sort().join(",");
}
