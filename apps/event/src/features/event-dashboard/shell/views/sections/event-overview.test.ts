import { describe, expect, it } from "vitest";
import type { PrismEventStageChecklist } from "@prism/types";
import { isEventDayClose, stageNotes } from "./event-overview";

describe("event overview", () => {
  it("offers the event-day start only from the day before the event", () => {
    const now = new Date("2026-11-01T02:00:00Z"); // Nov 1, 10:00 Manila
    expect(isEventDayClose("2027-06-15", now)).toBe(false);
    expect(isEventDayClose("2026-11-03", now)).toBe(false);
    expect(isEventDayClose("2026-11-02", now)).toBe(true);
    expect(isEventDayClose("2026-11-01T09:00:00+08:00", now)).toBe(true);
  });

  it("notes when each finished stage passed, how far the current one is, and when the event day comes", () => {
    const readiness = {
      track: { acceptedAt: "2026-09-02T02:00:00.000Z", proposalApprovedAt: "2026-09-30T02:00:00.000Z", conformeSignedAt: "2026-10-13T02:00:00.000Z", endedAt: null },
      checklist: [
        { key: "billing", status: "late" }, { key: "suppliers", status: "done" }, { key: "run-sheet", status: "todo" },
      ],
    } as unknown as PrismEventStageChecklist;
    expect(stageNotes("planning", readiness, "2026-12-11")).toEqual({
      inquiry: "Accepted Sep 2",
      briefing_proposal: "Approved Sep 30",
      conforme: "Signed Oct 13",
      planning: "1 of 3 done",
      event_day: "Dec 11",
    });
  });
});
