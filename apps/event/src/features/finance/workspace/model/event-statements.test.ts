import { describe, expect, it } from "vitest";
import type { PrismBillingSource, PrismBillingStatement } from "@prism/types";
import { eventStatementRows, sourcesWaitingToBill, statementsHeadline } from "./event-statements";

const source = (id: string, sourceLabel: string, status = "approved") => ({ id, eventId: "evt_1", sourceLabel, status } as PrismBillingSource);
const statement = (id: string, number: string, sourceId: string, generatedAt: string, extra: Partial<PrismBillingStatement> = {}) =>
  ({ id, eventId: "evt_1", number, sourceId, generatedAt, status: "generated", sentAt: null, ...extra } as PrismBillingStatement);

const conforme = source("src_conforme", "Signed conforme · proposal v1 (Option B)");
const addendum = source("src_addendum", "Post-event addendum CF-2026-CON4TE-P1");

describe("an event's statements", () => {
  it("lists each statement the client gets, oldest first, with what it bills from and whether it was sent", () => {
    const rows = eventStatementRows([
      statement("bill_7", "BS-2026-0007", "src_addendum", "2026-12-01T05:00:00.000Z", { sentAt: "2026-12-01T05:00:01.000Z" }),
      statement("bill_6", "BS-2026-0006", "src_conforme", "2026-11-20T05:00:00.000Z"),
      statement("bill_5", "BS-2026-0005", "src_conforme", "2026-11-19T05:00:00.000Z", { status: "superseded" }),
      { ...statement("bill_other", "BS-2026-0001", "src_conforme", "2026-11-01T00:00:00.000Z"), eventId: "evt_2" },
    ], [conforme, addendum], "evt_1");

    expect(rows.map((row) => [row.statement.number, row.from, row.sent])).toEqual([
      ["BS-2026-0006", "From the signed conforme · proposal v1 (Option B)", false],
      ["BS-2026-0007", "From post-event addendum CF-2026-CON4TE-P1", true],
    ]);
    expect(statementsHeadline(rows)).toBe("2 statements · 1 not sent");
    expect(statementsHeadline(rows.filter((row) => row.sent))).toBe("1 statement");
  });

  it("keeps only the sources nothing has been issued from yet", () => {
    const draft = source("src_draft", "Extra AV rental", "draft");
    const statements = [statement("bill_6", "BS-2026-0006", "src_conforme", "2026-11-20T05:00:00.000Z"), statement("bill_5", "BS-2026-0005", "src_addendum", "2026-11-19T05:00:00.000Z", { status: "superseded" })];
    expect(sourcesWaitingToBill([conforme, addendum, draft], statements).map((row) => row.id)).toEqual(["src_addendum", "src_draft"]);
  });
});
