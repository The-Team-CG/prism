import { describe, expect, it } from "vitest";
import type { PrismEvent } from "@prism/types";
import { clientEventDateLabel, type ClientDashboardAction } from "../../workspace/model/client-dashboard-view-rules";
import { clientHomeSummaryLine, eventCountdown, orderClientActionsByUrgency, timeOfDayGreeting } from "./client-home-summary";

function action(id: string, patch: Partial<ClientDashboardAction> = {}): ClientDashboardAction {
  return {
    id, title: id, description: "", detail: "", ctaLabel: "Open", icon: () => null, targetTab: "overview", status: "open", tone: "primary", stage: "needs_client", ...patch,
  } as ClientDashboardAction;
}

describe("client home attention summary", () => {
  it("puts blockers first, then what holds a stage back, and keeps the given order otherwise", () => {
    const ordered = orderClientActionsByUrgency([
      action("later"), action("holding", { blocking: true }), action("blocker", { priority: "critical" }), action("later-2"), action("attention", { priority: "attention" }),
    ]);
    expect(ordered.map((item) => item.id)).toEqual(["blocker", "holding", "attention", "later", "later-2"]);
  });


  it("greets by time of day", () => {
    expect([0, 11, 12, 17, 18, 23].map(timeOfDayGreeting)).toEqual(["Good morning", "Good morning", "Good afternoon", "Good afternoon", "Good evening", "Good evening"]);
  });

  it("sums up what is waiting on the client in one sentence", () => {
    expect(clientHomeSummaryLine([])).toBe("Nothing needs you right now.");
    expect(clientHomeSummaryLine([action("a", { eventId: "e1" })])).toBe("1 thing needs you.");
    expect(clientHomeSummaryLine([action("a", { eventId: "e1" }), action("b", { eventId: "e1" })])).toBe("2 things need you.");
    expect(clientHomeSummaryLine([action("a", { eventId: "e1" }), action("b", { eventId: "e2" })])).toBe("2 things need you across 2 events.");
  });
});
