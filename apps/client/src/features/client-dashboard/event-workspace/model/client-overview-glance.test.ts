import { describe, expect, it } from "vitest";
import { clientJourney, ocularVisitLine, sinceLastVisitItems, stageReachedMessage, paymentTotals } from "./client-overview-glance";

describe("client overview at a glance", () => {
  it("walks the client's seven steps: finished ones with when, the current one with what is left, then the event day", () => {
    const planning = { status: "planning", archived: false, clientPortalStatus: "unlocked" as const, proposalClientStatus: "approved" as const, eventDate: "2026-12-11" };
    const steps = clientJourney({ event: planning, hasBriefing: true, briefingAt: "2026-09-14T02:00:00.000Z", proposalAt: "2026-10-02", conformeAt: "2026-10-12", leftForYou: 2 });
    expect(steps.map((step) => [step.label, step.state, step.note])).toEqual([
      ["Request", "done", undefined],
      ["Briefing", "done", "Sep 14"],
      ["Proposal", "done", "Approved Oct 2"],
      ["Conforme", "done", "Signed Oct 12"],
      ["Planning", "current", "2 left for you"],
      ["Event day", "next", "Dec 11"],
      ["After", "next", "Feedback"],
    ]);
    // Before the proposal is approved, the briefing comes first until the client sends it.
    const early = { ...planning, status: "briefing", clientPortalStatus: "limited" as const, proposalClientStatus: "pending" as const };
    expect(clientJourney({ event: early, hasBriefing: false, proposalAt: null, conformeAt: null, leftForYou: 1 }).find((step) => step.state === "current")?.id).toBe("briefing");
    expect(clientJourney({ event: early, hasBriefing: true, briefingAt: "2026-11-22", proposalAt: null, conformeAt: null, leftForYou: 0 }).find((step) => step.state === "current")).toMatchObject({ id: "proposal", note: "Nothing waiting on you" });
  });

  it("fills the current step's bar as far as it has got: planning items done, or half once the proposal waits on the client", () => {
    const planning = { status: "planning", archived: false, clientPortalStatus: "unlocked" as const, proposalClientStatus: "approved" as const, eventDate: "2026-12-11" };
    const current = (steps: ReturnType<typeof clientJourney>) => steps.find((step) => step.state === "current");
    expect(current(clientJourney({ event: planning, hasBriefing: true, proposalAt: null, conformeAt: null, leftForYou: 1, planning: { done: 2, total: 3 } }))?.progress).toBeCloseTo(2 / 3);
    const reviewing = { ...planning, status: "briefing", clientPortalStatus: "limited" as const, proposalClientStatus: "pending" as const };
    expect(current(clientJourney({ event: reviewing, hasBriefing: true, proposalAt: null, conformeAt: null, leftForYou: 1, proposalWaiting: true }))).toMatchObject({ id: "proposal", progress: 0.5 });
    expect(current(clientJourney({ event: reviewing, hasBriefing: true, proposalAt: null, conformeAt: null, leftForYou: 0 }))?.progress).toBeUndefined();
  });

  it("says what is new since the last visit, leaving out zeros and counts still loading", () => {
    expect(sinceLastVisitItems({ unreadMessages: 2, newFiles: 1, unreadNotices: 0 })).toEqual([
      { id: "messages", text: "2 new messages" },
      { id: "files", text: "1 new file" },
    ]);
    expect(sinceLastVisitItems({ unreadMessages: undefined, newFiles: 0, unreadNotices: 3 })).toEqual([{ id: "notices", text: "3 unread notices" }]);
  });

  it("puts an asked-for venue visit in Coming up: dated once scheduled, waiting on PMCM while requested", () => {
    const visit = { eventId: "e1", clientNote: null, scheduleNote: null, requestedAt: "2026-11-10T02:00:00.000Z", scheduledAt: null };
    expect(ocularVisitLine({ ...visit, status: "requested" })).toEqual({ label: "Venue visit requested · PMCM will set the date", at: null });
    expect(ocularVisitLine({ ...visit, status: "scheduled", scheduledAt: "2026-11-20T02:00:00.000Z" })).toEqual({ label: "Venue visit", at: "2026-11-20T02:00:00.000Z" });
    expect(ocularVisitLine({ ...visit, status: "scheduled", scheduledAt: "2026-11-20T02:00:00.000Z", scheduleNote: "Bring the Gate 2 badge" })?.note).toBe("Bring the Gate 2 badge");
    expect(ocularVisitLine({ ...visit, status: "completed" })).toBeNull();
    expect(ocularVisitLine(null)).toBeNull();
  });

  it("totals live payment milestones, ignoring replaced ones and overpayments", () => {
    expect(paymentTotals([
      { amount: 100, amountPaid: 100, supersededAt: null },
      { amount: 300, amountPaid: 50 },
      { amount: 500, amountPaid: 500, supersededAt: "2026-11-01T00:00:00.000Z" },
      { amount: 50, amountPaid: 80 },
    ])).toEqual({ billed: 450, paid: 200 });
    expect(paymentTotals([])).toEqual({ billed: 0, paid: 0 });
  });


  it("announces a stage only when the event has moved on since the client last looked", () => {
    expect(stageReachedMessage("briefing_proposal", "planning")).toBe("Your event moved to Pre-planning");
    expect(stageReachedMessage(null, "planning")).toBeNull();
    expect(stageReachedMessage("planning", "planning")).toBeNull();
    expect(stageReachedMessage("event_day", "planning")).toBeNull();
    expect(stageReachedMessage("not-a-stage", "planning")).toBeNull();
  });
});
