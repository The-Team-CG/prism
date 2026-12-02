/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismCoordinatorRoleView } from "@prism/types";
import { CoordinatorTimelineCard } from "./coordinator-view-sections";

const runSheet = vi.hoisted(() => ({
  eventId: "evt_1", scope: "coordinator", generatedAt: "", supplierWindowsVisible: true, days: [{ id: "d1", dayDate: "2026-12-02", label: "Main day" }],
  day: { id: "d1", eventId: "evt_1", dayDate: "2026-12-02", label: "Main day", status: "active", segments: [] },
  guestOperations: { registrationPlatform: { platformType: "xperto", status: "confirmed", setupConfirmationStatus: "confirmed", expectedPaxMin: 357, expectedPaxMax: 420 }, walkIn: { policy: "closed", threshold: null }, rosterVerification: { verified: 12, pending: 4, flagged: 0 }, registrationStaff: [] },
  coordinators: [], supplierCommitments: [], openTasks: [], openIssues: [],
  entries: [
    { id: "segment:s1", kind: "segment", at: "2026-12-02T05:00:00Z", endAt: "2026-12-02T06:00:00Z", title: "Lunch and entertainment", status: "active", ownerLabel: "General Coordinator", location: "Ballroom", referenceId: "s1", severity: null, carriedOver: false },
    { id: "segment:s2", kind: "segment", at: "2026-12-02T06:00:00Z", endAt: "2026-12-02T07:00:00Z", title: "Awards and recognition", status: "planned", ownerLabel: "Stage Director", location: "Main stage", referenceId: "s2", severity: null, carriedOver: false },
  ],
}));
vi.mock("@/features/live-ops/schedule", () => ({
  LiveOpsScheduleDesk: () => null,
  useRunSheetViewModel: () => ({ runSheet, now: new Date("2026-12-02T05:22:00Z"), loading: false, error: null, selectedDayId: "d1", selectDay: vi.fn(), reload: vi.fn() }),
}));
vi.mock("@/features/live-ops/handoff-brief", () => ({ HandoffBriefPanel: () => null }));

afterEach(cleanup);

describe("coordinator run sheet", () => {
  it("says PMCM has not published the run sheet and lets the coordinator check again", () => {
    const onCheckAgain = vi.fn();
    const roleView = { event: { id: "evt_1" }, schedule: { authored: false }, timer: null } as unknown as PrismCoordinatorRoleView;

    render(<CoordinatorTimelineCard roleView={roleView} onCheckAgain={onCheckAgain} />);

    expect(screen.getByText("PMCM hasn't published the run sheet for this event yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(onCheckAgain).toHaveBeenCalledTimes(1);
  });

  it("shows the live programme with the running segment marked as mine, its time left, and the now line after it", () => {
    const roleView = { event: { id: "evt_1" }, role: "General Coordinator", assignment: { coordinatorName: "Anthony Torres" }, schedule: { authored: true }, timer: null } as unknown as PrismCoordinatorRoleView;

    render(<CoordinatorTimelineCard roleView={roleView} />);

    expect(screen.getByText(/357–420 guests expected · 12 verified · 4 pending · walk-ins closed/)).toBeTruthy();
    const items = within(screen.getByRole("list", { name: "Run sheet" })).getAllByRole("listitem");
    expect(items[0].textContent).toMatch(/Lunch and entertainmentYours38 min left/);
    expect(screen.getByRole("separator").getAttribute("aria-label")).toMatch(/^Now/);

    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(within(screen.getByRole("list", { name: "Run sheet" })).queryByText("Awards and recognition")).toBeNull();
  });
});
