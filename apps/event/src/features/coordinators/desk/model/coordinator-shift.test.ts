import { describe, expect, it } from "vitest";
import type { PrismCoordinatorRoleView } from "@prism/types";
import { eventCountdown, eventPhase, formatCountdown, issueAreaOptions, coordinatorWork, lateLabel, minutesLate, quickIssueTitle, runSheetNowAndNext, shiftNextUp, workSummary } from "./coordinator-shift";

type Task = PrismCoordinatorRoleView["tasks"][number];
type Issue = PrismCoordinatorRoleView["urgentIssues"][number];

const task = (overrides: Partial<Task>): Task => ({ id: "t", eventId: "e", title: "Task", assignedRole: "General Coordinator", ownerName: "", priority: "normal", status: "open", notes: "", createdAt: "", updatedAt: "", ...overrides });
const issue = (overrides: Partial<Issue>): Issue => ({ id: "i", eventId: "e", title: "Issue", description: "", severity: "high", status: "open", affectedArea: "", ownerRole: "", ownerName: "", resolution: "", openedBy: "", createdAt: "", updatedAt: "", ...overrides });

describe("eventCountdown", () => {
  it("reads the event day as Today and counts the days before it", () => {
    expect(eventCountdown("2026-11-20T00:00:00.000Z", "2026-11-20")).toEqual({ value: "Today", label: "Event day" });
    expect(eventCountdown("2026-11-21", "2026-11-20")).toEqual({ value: "1", label: "day to go" });
    expect(eventCountdown("2026-12-01", "2026-11-20")).toEqual({ value: "11", label: "days to go" });
  });

  it("shows no figure once the event is over or has no date", () => {
    expect(eventCountdown("2026-11-19", "2026-11-20")).toBeUndefined();
    expect(eventCountdown(undefined, "2026-11-20")).toBeUndefined();
  });
});

describe("shiftNextUp", () => {
  it("puts open issues first, most serious first, then open tasks by deadline", () => {
    const items = shiftNextUp({
      urgentIssues: [issue({ id: "minor", severity: "low" }), issue({ id: "fixed", status: "resolved" }), issue({ id: "fire", severity: "critical" })],
      tasks: [task({ id: "later", dueAt: "2026-11-20T12:00:00Z" }), task({ id: "sooner", dueAt: "2026-11-20T09:00:00Z" }), task({ id: "done", status: "done" })],
    });

    expect(items.map((item) => (item.kind === "task" ? item.task.id : item.issue.id))).toEqual(["fire", "minor", "sooner", "later"]);
  });

  it("says how late a deadline is in minutes, then hours", () => {
    const now = Date.parse("2026-11-20T13:22:00Z");
    expect(minutesLate("2026-11-20T09:00:00Z", now)).toBe(262);
    expect(lateLabel(262)).toBe("4 h late");
    expect(lateLabel(12)).toBe("12 min late");
    expect(minutesLate("2026-11-20T14:00:00Z", now)).toBeNull();
    expect(minutesLate(null, now)).toBeNull();
  });
});

describe("on site", () => {
  const segment = (overrides: Record<string, unknown>) => ({ id: "s", dayId: "d", sequence: 1, title: "Segment", plannedStartAt: "2026-11-20T10:00:00Z", plannedEndAt: "2026-11-20T11:00:00Z", ownerRole: "", location: "", status: "planned", actualStartedAt: null, actualEndedAt: null, startVarianceMinutes: null, endVarianceMinutes: null, ...overrides });
  const schedule = (segments: ReturnType<typeof segment>[]) => ({ eventId: "e", authored: true, serverTime: "", days: [{ id: "d", eventId: "e", dayDate: "2026-11-20", label: "Day 1", status: "active", segments }] });

  it("places the coordinator before, on or after the event day", () => {
    expect(eventPhase("2026-11-21", "2026-11-20")).toBe("before");
    expect(eventPhase("2026-11-20T00:00:00Z", "2026-11-20")).toBe("day");
    expect(eventPhase("2026-11-19", "2026-11-20")).toBe("after");
  });

  it("follows PMCM when it starts the event day early or records the end", () => {
    // Ingress the night before: PMCM started the event day, so the coordinator is on the day.
    expect(eventPhase("2026-11-21", "2026-11-20", { status: "event_day" })).toBe("day");
    expect(eventPhase("2026-11-20", "2026-11-20", { status: "event_day", actualEndedAt: "2026-11-20T22:00:00Z" })).toBe("after");
    expect(eventPhase("2026-11-21", "2026-11-20", { status: "planning" })).toBe("before");
  });

  it("reads what is on from the live timer and what follows from the next planned segment", () => {
    const run = schedule([
      segment({ id: "dinner", title: "Dinner", plannedStartAt: "2026-11-20T11:00:00Z", status: "complete" }),
      segment({ id: "dance", title: "First dance", plannedStartAt: "2026-11-20T12:00:00Z", status: "active", location: "Main Hall" }),
      segment({ id: "toasts", title: "Toasts", plannedStartAt: "2026-11-20T12:30:00Z" }),
    ]);

    const live = runSheetNowAndNext(run as never, { status: "active", label: "", segmentId: "dance", secondsRemaining: 522, serverTime: "" });
    expect([live.now?.title, live.next?.title, live.secondsRemaining]).toEqual(["First dance", "Toasts", 522]);
    expect(runSheetNowAndNext(run as never, undefined).now?.title).toBe("First dance");
    expect(runSheetNowAndNext({ ...run, authored: false } as never, undefined)).toEqual({ upcoming: [] });
    expect(runSheetNowAndNext(run as never, { status: "active", label: "", segmentId: "dance", secondsRemaining: 900, secondsElapsed: 2700, serverTime: "" }).progress).toBe(0.75);
  });

  it("shows the countdown as minutes and seconds, with hours past an hour", () => {
    expect(formatCountdown(522)).toBe("8:42");
    expect(formatCountdown(3900)).toBe("1:05:00");
    expect(formatCountdown(-5)).toBe("0:00");
  });

  it("leads a quick report's title with its kind, using the note or else the area", () => {
    expect(quickIssueTitle("Supplier", "Caterer 30 minutes late\nno word yet", "Kitchen")).toBe("Supplier: Caterer 30 minutes late");
    expect(quickIssueTitle("Equipment", "  ", "Stage")).toBe("Equipment issue · Stage");
    expect(quickIssueTitle("Other", "", "")).toBe("Other issue");
  });

  it("offers each place to report from once: run sheet locations, then earlier reports, then the venue", () => {
    const options = issueAreaOptions({
      schedule: schedule([segment({ location: "Main Hall" }), segment({ location: "Stage" }), segment({ location: "main hall" })]) as never,
      urgentIssues: [issue({ affectedArea: "Kitchen" }), issue({ affectedArea: "" })],
    }, "Garden Pavilion");

    expect(options).toEqual(["Main Hall", "Stage", "Kitchen", "Garden Pavilion"]);
  });
});

describe("Tasks & issues", () => {
  it("splits open work into mine and the team's, blocked then started then by deadline, and keeps finished work apart", () => {
    const work = coordinatorWork({
      urgentIssues: [issue({ id: "fire", severity: "critical" }), issue({ id: "fixed", status: "resolved" })],
      tasks: [
        task({ id: "later", dueAt: "2026-11-20T12:00:00Z" }),
        task({ id: "started", status: "in_progress", dueAt: "2026-11-20T13:00:00Z" }),
        task({ id: "stuck", status: "blocked" }),
        task({ id: "theirs", ownerName: "Paolo Reyes" }),
        task({ id: "finished", status: "done" }),
        task({ id: "gone", status: "cancelled" }),
      ],
    }, (item) => item.ownerName === "");

    expect(work.issues.map((item) => item.id)).toEqual(["fire"]);
    expect(work.mine.map((item) => item.id)).toEqual(["stuck", "started", "later"]);
    expect(work.team.map((item) => item.id)).toEqual(["theirs"]);
    expect(work.doneTasks.map((item) => item.id)).toEqual(["finished"]);
    expect(work.resolvedIssues.map((item) => item.id)).toEqual(["fixed"]);
  });

  it("counts open issues, open tasks and blocked ones, or says nothing is open", () => {
    expect(workSummary({ urgentIssues: [issue({})], tasks: [task({}), task({ status: "blocked" }), task({ status: "done" })] })).toBe("1 open issue · 2 open tasks · 1 blocked");
    expect(workSummary({ urgentIssues: [issue({ status: "resolved" })], tasks: [] })).toBe("Nothing open right now");
  });
});
