/** @vitest-environment jsdom */
import { createElement, type ReactNode } from "react";
import { act, renderHook as renderTestHook, waitFor } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_DAY_LIVE_UPDATE_INTERVAL_MS } from "@/features/live-ops/workspace/view-models/use-event-day-live-updates";

// Mocked so no request can leave during the test. The regression assertion is
// literally "this was never called".
vi.mock("../use-cases/coordinator-desk-actions", () => ({
  loadCoordinatorRoleView: vi.fn(async () => null),
  acknowledgeAndRefreshRoleView: vi.fn(async () => null),
  acknowledgeCoordinatorAssignment: vi.fn(async () => undefined),
  withdrawAndRefreshWorkspace: vi.fn(async () => undefined),
  createTaskAndRefreshRoleView: vi.fn(async () => null),
  createUrgentIssueAndRefreshRoleView: vi.fn(async () => null),
  requestTaskReassignmentAndRefreshRoleView: vi.fn(async () => null),
  markAttendanceAndRefreshRoleView: vi.fn(async () => null),
}));

// The focus read the shell starts with the workspace; by default it names no event, so each test's own read runs.
const focusFetch = vi.hoisted(() => vi.fn(async (): Promise<unknown> => null));
vi.mock("../data/coordinators-repository", () => ({
  coordinatorFocusRoleView: { name: "coordinator.focus-role-view", staleMs: 30_000, fetch: focusFetch },
}));

// Each render gets its own portal cache, as each signed-in coordinator does.
const wrapper = ({ children }: { children: ReactNode }) => createElement(PortalQueryProvider, { actorKey: "marco@pmcm.test", children });
const renderHook: typeof renderTestHook = (callback, options) => renderTestHook(callback, { wrapper, ...options });

import {
  acknowledgeAndRefreshRoleView,
  acknowledgeCoordinatorAssignment,
  withdrawAndRefreshWorkspace,
  createTaskAndRefreshRoleView,
  loadCoordinatorRoleView,
  markAttendanceAndRefreshRoleView,
} from "../use-cases/coordinator-desk-actions";
import { useCoordinatorViewModel } from "./use-coordinator-view-model";

const SESSION = { name: "Marco Santos", email: "marco@pmcm.test", role: "coordinator" };
const EVENT = { id: "evt_1", eventName: "Ayala Tech Summit", clientName: "Ana Reyes", eventDate: "2026-06-18" };

const LIVE = {
  id: "coord_asg_1",
  eventId: "evt_1",
  coordinatorName: "Marco Santos",
  role: "Floor Director",
  status: "acknowledged",
  attendanceStatus: "pending",
};
const REPLACED = { ...LIVE, status: "replaced", attendanceStatus: "replaced" };

afterEach(() => {
  vi.useRealTimers();
});

function workspace(assignment: Record<string, unknown>) {
  return { assignments: [assignment], events: [EVENT] } as never;
}

function renderVm(assignment: Record<string, unknown>) {
  return renderHook(
    ({ asg }: { asg: Record<string, unknown> }) =>
      useCoordinatorViewModel({
        session: SESSION as never,
        state: workspace(asg),
        onRefresh: async () => {},
      }),
    { initialProps: { asg: assignment } },
  );
}

describe("EP-11-S03: pending Absent confirm must not survive a replacement", () => {
  // The event is 2026-06-18; these confirm flows only run inside its attendance window, on the event day.
  beforeEach(() => {
    vi.mocked(markAttendanceAndRefreshRoleView).mockClear();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-06-18T10:00:00.000Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("offers no attendance mark once the event window has closed, so nothing can be recorded late", () => {
    vi.setSystemTime(new Date("2026-11-02T10:00:00.000Z"));
    const { result } = renderVm(LIVE);

    expect(result.current.attendanceForm.windowOpen).toBe(false);
    expect(result.current.attendanceForm.canMark).toBe(false);
    act(() => result.current.attendanceForm.mark("absent"));
    expect(result.current.attendanceForm.pendingChoice).toBeNull();
    expect(markAttendanceAndRefreshRoleView).not.toHaveBeenCalled();
  });

  it("clears the pending confirm when the assignment becomes replaced", async () => {
    const { result, rerender } = renderVm(LIVE);

    act(() => result.current.attendanceForm.mark("absent"));
    await waitFor(() => expect(result.current.attendanceForm.pendingChoice).toBe("absent"));

    rerender({ asg: REPLACED });

    await waitFor(() => expect(result.current.attendanceForm.pendingChoice).toBeNull());
  });

  it("refuses to submit a pending confirm once the assignment is replaced", async () => {
    const { result, rerender } = renderVm(LIVE);

    act(() => result.current.attendanceForm.mark("absent"));
    await waitFor(() => expect(result.current.attendanceForm.pendingChoice).toBe("absent"));

    rerender({ asg: REPLACED });
    act(() => result.current.attendanceForm.confirm());

    expect(markAttendanceAndRefreshRoleView).not.toHaveBeenCalled();
  });
});

describe("legacy coordinator task creation", () => {
  // The API refuses new tasks from an assignment whose role predates the catalog, so the desk says why instead of
  // sending a request that fails with a 403.
  it("does not offer task logging to a coordinator whose saved role is outside the catalog, and says why", async () => {
    vi.mocked(loadCoordinatorRoleView).mockResolvedValue({
      role: "Volunteer Lead",
      assignment: { coordinatorName: "Marco Santos" },
    } as never);

    const { result } = renderVm({ ...LIVE, role: "Volunteer Lead" });
    await waitFor(() => expect(result.current.taskForm.blockedReason).not.toBeNull());

    expect(result.current.taskForm.roleOptions).toEqual([]);
    expect(result.current.taskForm.blockedReason).toContain('"Volunteer Lead"');
    expect(result.current.taskForm.blockedReason).toContain("Ask PMCM to update your assignment");

    act(() => result.current.taskForm.setTitle("Check arrival desk"));
    let sent = true;
    await act(async () => { sent = await result.current.taskForm.submit(); });

    expect(sent).toBe(false);
    expect(createTaskAndRefreshRoleView).not.toHaveBeenCalled();
    expect(result.current.taskForm.error).toBe(result.current.taskForm.blockedReason);
  });

  it("lets a catalog-role coordinator log only for their own role", async () => {
    vi.mocked(loadCoordinatorRoleView).mockResolvedValue({
      role: "Floor Director",
      assignment: { coordinatorName: "Marco Santos" },
    } as never);

    const { result } = renderVm({ ...LIVE, role: "Floor Director" });
    await waitFor(() => expect(result.current.taskForm.roleOptions).toEqual(["Floor Director"]));

    expect(result.current.taskForm.blockedReason).toBeNull();
    act(() => result.current.taskForm.setRole("Usher"));
    expect(result.current.taskForm.role).toBe("Floor Director");
  });
});

describe("coordinator event selection", () => {
  it("opens the default event from the focus read started with the workspace, without its own role-view request", async () => {
    vi.mocked(loadCoordinatorRoleView).mockClear();
    focusFetch.mockResolvedValueOnce({ role: "Floor Director", event: EVENT, tasks: [{ id: "task_focus" }] });

    const { result } = renderVm(LIVE);

    await waitFor(() => expect(result.current.roleView?.tasks).toEqual([{ id: "task_focus" }]));
    expect(result.current.event?.id).toBe("evt_1");
    expect(loadCoordinatorRoleView).not.toHaveBeenCalled();
  });

  it("shows the focus read's failure instead of loading the event again", async () => {
    vi.mocked(loadCoordinatorRoleView).mockClear();
    focusFetch.mockRejectedValueOnce(new Error("Role view unavailable"));

    const { result } = renderVm(LIVE);

    await waitFor(() => expect(result.current.roleViewError).toBe("Role view unavailable"));
    expect(loadCoordinatorRoleView).not.toHaveBeenCalled();
  });

  it("switches to another assigned event and reloads only that event's role view", async () => {
    vi.mocked(loadCoordinatorRoleView).mockClear();
    const secondEvent = { ...EVENT, id: "evt_2", eventName: "Leadership Forum", eventDate: "2026-10-12", venue: "Harbor Hall" };
    const secondAssignment = { ...LIVE, id: "coord_asg_2", eventId: "evt_2", role: "Usher" };
    const { result } = renderHook(() => useCoordinatorViewModel({
      session: SESSION as never,
      state: { assignments: [LIVE, secondAssignment], events: [EVENT, secondEvent] } as never,
      onRefresh: async () => {},
    }));

    // With several assigned events, one opens by default instead of an empty "choose an event" screen.
    expect(result.current.event).toBeDefined();
    act(() => result.current.selectEvent("evt_1"));
    await waitFor(() => expect(result.current.event?.id).toBe("evt_1"));
    act(() => result.current.selectEvent("evt_2"));

    await waitFor(() => expect(result.current.event?.id).toBe("evt_2"));
    expect(result.current.assignment?.id).toBe("coord_asg_2");
    await waitFor(() => expect(loadCoordinatorRoleView).toHaveBeenCalledWith(SESSION, "evt_2"));
  });

  it("refreshes the selected coordinator event's tasks and check-in count every 30 seconds", async () => {
    vi.useFakeTimers();
    vi.mocked(loadCoordinatorRoleView).mockReset();
    vi.mocked(loadCoordinatorRoleView)
      .mockResolvedValueOnce({
        role: "Floor Director",
        tasks: [{ id: "task_1" }],
        guestAttendanceCount: 2,
      } as never)
      .mockResolvedValueOnce({
        role: "Floor Director",
        tasks: [{ id: "task_1" }, { id: "task_2" }],
        guestAttendanceCount: 5,
      } as never);

    const { result, unmount } = renderHook(() => useCoordinatorViewModel({
      session: SESSION as never,
      state: workspace(LIVE),
      onRefresh: async () => {},
    }));

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.roleView?.tasks).toHaveLength(1);
    expect(result.current.roleView?.guestAttendanceCount).toBe(2);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(EVENT_DAY_LIVE_UPDATE_INTERVAL_MS);
    });

    expect(loadCoordinatorRoleView).toHaveBeenCalledTimes(2);
    expect(loadCoordinatorRoleView).toHaveBeenLastCalledWith(SESSION, "evt_1");
    expect(result.current.roleView?.tasks).toHaveLength(2);
    expect(result.current.roleView?.guestAttendanceCount).toBe(5);
    unmount();
  });

  it("ignores a previous event response that arrives after the selected event response", async () => {
    let resolveFirst!: (value: never) => void;
    const firstResponse = new Promise<never>((resolve) => { resolveFirst = resolve; });
    vi.mocked(loadCoordinatorRoleView).mockReset();
    vi.mocked(loadCoordinatorRoleView).mockImplementation(async (_session, eventId) =>
      eventId === "evt_1" ? firstResponse : ({ role: "Usher" } as never),
    );
    const secondEvent = { ...EVENT, id: "evt_2", eventName: "Leadership Forum" };
    const secondAssignment = { ...LIVE, id: "coord_asg_2", eventId: "evt_2", role: "Usher" };
    const { result } = renderHook(() => useCoordinatorViewModel({
      session: SESSION as never,
      state: { assignments: [LIVE, secondAssignment], events: [EVENT, secondEvent] } as never,
      onRefresh: async () => {},
    }));

    act(() => result.current.selectEvent("evt_1"));
    await waitFor(() => expect(loadCoordinatorRoleView).toHaveBeenCalledWith(SESSION, "evt_1"));
    act(() => result.current.selectEvent("evt_2"));
    await waitFor(() => expect(result.current.roleView?.role).toBe("Usher"));

    await act(async () => { resolveFirst({ role: "Floor Director" } as never); });
    expect(result.current.roleView?.role).toBe("Usher");
    vi.mocked(loadCoordinatorRoleView).mockImplementation(async () => null as never);
  });
});

describe("archived coordinator event selection", () => {
  it("loads historical records, blocks actions, and restores actions after returning to a current event", async () => {
    vi.clearAllMocks();
    vi.mocked(loadCoordinatorRoleView).mockResolvedValue({ role: "Floor Director", assignment: LIVE } as never);
    const archivedEvent = { ...EVENT, id: "evt_archived", eventName: "Archived Forum", archived: true };
    const archivedAssignment = { ...LIVE, id: "asg_archived", eventId: archivedEvent.id };
    const { result } = renderHook(() => useCoordinatorViewModel({ session: SESSION as never,
      state: { events: [EVENT, archivedEvent], assignments: [LIVE, archivedAssignment] } as never, onRefresh: async () => {} }));
    act(() => result.current.selectEvent(archivedEvent.id));
    await waitFor(() => expect(loadCoordinatorRoleView).toHaveBeenCalledWith(SESSION, archivedEvent.id));
    expect(result.current.readOnly).toBe(true);
    expect(result.current.attendanceForm.canMark).toBe(false);
    act(() => result.current.taskForm.setTitle("Historic task"));
    await act(async () => {
      await result.current.taskForm.submit();
      await result.current.acknowledge();
      await result.current.withdraw("Sick");
      result.current.attendanceForm.mark("present");
    });
    expect(createTaskAndRefreshRoleView).not.toHaveBeenCalled();
    expect(acknowledgeAndRefreshRoleView).not.toHaveBeenCalled();
    expect(withdrawAndRefreshWorkspace).not.toHaveBeenCalled();
    expect(markAttendanceAndRefreshRoleView).not.toHaveBeenCalled();
    act(() => result.current.selectEvent(EVENT.id));
    await waitFor(() => {
      expect(result.current.readOnly).toBe(false);
      expect(result.current.status).toBe("success");
      expect(result.current.roleView?.assignment?.coordinatorName).toBe(SESSION.name);
    });
    await act(async () => result.current.taskForm.submit());
    expect(createTaskAndRefreshRoleView).toHaveBeenCalledWith(expect.objectContaining({ eventId: EVENT.id }));
  });
});

describe("answering assignments from the Assignments page", () => {
  it("confirms another event's assignment without reloading the open event, and withdraws with the reason", async () => {
    const other = { id: "evt_2", eventName: "HIMAP Year End Party", clientName: "HIMAP", eventDate: "2026-12-11" };
    const otherAssignment = { ...LIVE, id: "asg_2", eventId: "evt_2", status: "assigned" };
    const onRefresh = vi.fn(async () => {});
    const { result } = renderHook(() => useCoordinatorViewModel({ session: SESSION as never, state: { events: [EVENT, other], assignments: [LIVE, otherAssignment] } as never, onRefresh }));
    act(() => result.current.selectEvent("evt_1"));
    await waitFor(() => expect(result.current.event?.id).toBe("evt_1"));
    vi.mocked(acknowledgeAndRefreshRoleView).mockClear();

    await act(async () => {
      await result.current.answerAssignment({ eventId: "evt_2", assignmentId: "asg_2" }, "acknowledged");
      await result.current.withdrawAssignment({ eventId: "evt_2", assignmentId: "asg_2" }, "Family emergency");
    });

    expect(acknowledgeCoordinatorAssignment).toHaveBeenCalledWith("evt_2", "asg_2", { decision: "acknowledged" });
    expect(acknowledgeAndRefreshRoleView).not.toHaveBeenCalled();
    expect(withdrawAndRefreshWorkspace).toHaveBeenCalledWith(expect.objectContaining({ eventId: "evt_2", assignmentId: "asg_2", input: { reason: "Family emergency" } }));
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });
});
