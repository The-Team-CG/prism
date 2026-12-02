/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CoordinatorAttendanceControl, CoordinatorRoleData, CoordinatorTaskSheet, type CoordinatorAttendanceFormModel, type CoordinatorTaskFormModel } from "./coordinator-role-sections";
import { canCheckSuppliers, CoordinatorClearanceLog, type CoordinatorOperatorActionsModel } from "./coordinator-operator-sections";
import { CoordinatorSuppliersOnSite } from "./coordinator-now-page";
import { COORDINATOR_ATTENDANCE_CHOICES } from "../../model/coordinators-desk-rules";
import { chooseSelectOption, openSelect } from "../../../../../test-utils/radix-select";

afterEach(cleanup);

// The role brief card loads its own briefs; keep it off the network so a late failure cannot land after teardown.
vi.mock("@/features/coordinators/role-briefs/data/role-briefs-repository", () => ({
  roleBriefsRepository: { list: vi.fn(async () => []), save: vi.fn() },
}));

const me = { id: "asg_me", eventId: "evt_1", coordinatorId: "coord_me", coordinatorName: "Marco Santos", role: "Floor Director", status: "acknowledged", attendanceStatus: "pending" };
const sam = { id: "asg_sam", eventId: "evt_1", coordinatorId: "coord_sam", coordinatorName: "Sam Cruz", role: "Stage Director", status: "acknowledged", attendanceStatus: "present" };
const riley = { id: "asg_riley", eventId: "evt_1", coordinatorId: "coord_riley", coordinatorName: "Riley Tan", role: "Usher", status: "replaced", attendanceStatus: "replaced" };
const ana = { id: "asg_ana", eventId: "evt_1", coordinatorId: "coord_ana", coordinatorName: "Ana Reyes", role: "Usher", status: "cancelled", attendanceStatus: "pending" };

const task = (overrides: Record<string, unknown>) => ({ id: "task", eventId: "evt_1", title: "Task", assignedRole: "Floor Director", ownerName: "", priority: "normal", status: "open", notes: "", ...overrides });
const supplier = (overrides: Record<string, unknown>) => ({ id: "req", eventId: "evt_1", supplierId: "sup", supplierName: "Supplier", category: "Catering", assignmentStatus: "confirmed", readinessStatus: "confirmed", eventDayStatus: "arrived", verificationStatus: "self_reported", ...overrides });

function roleView(overrides: Record<string, unknown> = {}) {
  return {
    event: { id: "evt_1", eventName: "Gala", clientName: "Client", eventDate: "2026-10-01" },
    briefing: null,
    role: "Floor Director",
    assignment: me,
    tasks: [],
    urgentIssues: [],
    supplierStatuses: [],
    coordinatorAssignments: [me],
    guestAttendanceCount: 0,
    guestCheckIns: [],
    isDesignatedOperator: false,
    canMarkDelegatedAttendance: false,
    taskReassignmentRequests: [],
    ...overrides,
  };
}

function renderRoleData(view: Record<string, unknown>, actions: { operator?: Record<string, unknown>; taskTitle?: string; taskBlockedReason?: string } = {}) {
  const models = {
    taskForm: { blockedReason: actions.taskBlockedReason ?? null, title: actions.taskTitle ?? "", setTitle: vi.fn(), role: "Floor Director", setRole: vi.fn(), priority: "normal", setPriority: vi.fn(), notes: "", setNotes: vi.fn(), dueAt: "", setDueAt: vi.fn(), assignToMe: false, setAssignToMe: vi.fn(), roleOptions: ["Floor Director"], routesAway: false, busy: false, error: null, submit: vi.fn(async () => true) },
    reassignment: { busy: false, error: null, request: vi.fn() },
    taskActions: { busy: false, error: null, updateStatus: vi.fn(), blockTask: vi.fn(), unblockTask: vi.fn() },
    operatorActions: { busy: false, error: null, supplierBusy: false, supplierError: null, updateAttendance: vi.fn(), verifySupplier: vi.fn(), reportSupplierStatus: vi.fn(), ...actions.operator },
  };
  const props = { roleViewLoading: false, roleViewError: null, roleView: view, ...models };
  render(<CoordinatorRoleData {...(props as unknown as ComponentProps<typeof CoordinatorRoleData>)} />);
  return models;
}

/** Supplier check-ins as Now shows them to the operator and the ingress and egress coordinators. */
function renderSupplierChecks(view: Record<string, unknown>, operator: Record<string, unknown> = {}) {
  const actions = { busy: false, error: null, supplierBusy: false, supplierError: null, updateAttendance: vi.fn(), verifySupplier: vi.fn(), reportSupplierStatus: vi.fn(), ...operator };
  render(<CoordinatorSuppliersOnSite roleView={view as never} actions={actions as unknown as CoordinatorOperatorActionsModel} />);
  return { operatorActions: actions };
}

const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name: new RegExp(`^${name}`) }));
const samSwitch = () => within(screen.getByRole("group", { name: "Sam Cruz's attendance" }));

describe("coordinator role queue", () => {
  it("offers Start only on tasks this coordinator is allowed to update", () => {
    const models = renderRoleData(roleView({
      tasks: [
        task({ id: "own", title: "Stage cue check" }),
        task({ id: "colleague", title: "Aisle sweep", ownerName: "Taylor Reyes" }),
        task({ id: "general", title: "Bin run", assignedRole: "General Coordinator" }),
      ],
    }));

    const start = screen.getAllByRole("button", { name: "Start" });
    expect(start).toHaveLength(1);
    fireEvent.click(start[0]);
    expect(models.taskActions.updateStatus).toHaveBeenCalledWith("own", "in_progress");
  });

  it("moves an in-progress task to done and lets a finished one be reopened from Done", () => {
    const models = renderRoleData(roleView({ tasks: [task({ id: "running", title: "Doors", status: "in_progress" }), task({ id: "finished", title: "Load-in", status: "done" })] }));

    fireEvent.click(screen.getByRole("button", { name: "Mark done" }));
    openTab("Done");
    fireEvent.click(screen.getByRole("button", { name: "Reopen" }));

    expect(models.taskActions.updateStatus).toHaveBeenNthCalledWith(1, "running", "done");
    expect(models.taskActions.updateStatus).toHaveBeenNthCalledWith(2, "finished", "open");
  });
});

describe("Event Day System Operator controls", () => {
  const operatorView = (overrides: Record<string, unknown> = {}) => roleView({
    isDesignatedOperator: true,
    coordinatorAssignments: [me, sam, riley, ana],
    tasks: [task({ id: "cue", title: "Stage cue check" })],
    ...overrides,
  });

  it("marks attendance only for coordinators still working the event, on the Team tab", () => {
    renderRoleData(operatorView());
    openTab("Team");

    expect(screen.getByText("Sam Cruz")).toBeTruthy();
    expect(screen.queryByText(/Riley Tan/)).toBeNull();
    expect(screen.queryByText(/Ana Reyes/)).toBeNull();
    expect(samSwitch().getByRole("button", { name: "Present" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("records late arrivals straight away but asks before recording an absence", () => {
    const models = renderRoleData(operatorView());
    openTab("Team");

    fireEvent.click(samSwitch().getByRole("button", { name: "Late arrival" }));
    expect(models.operatorActions.updateAttendance).toHaveBeenCalledWith("asg_sam", "late");

    fireEvent.click(samSwitch().getByRole("button", { name: "Absent" }));
    expect(models.operatorActions.updateAttendance).toHaveBeenCalledTimes(1);
    const confirm = within(screen.getByRole("dialog", { name: "Mark Sam Cruz absent?" }));
    fireEvent.click(confirm.getByRole("button", { name: "Mark absent" }));
    expect(models.operatorActions.updateAttendance).toHaveBeenLastCalledWith("asg_sam", "absent");
  });

  it("drops the absence prompt without recording anything when the operator keeps the status", () => {
    const models = renderRoleData(operatorView());
    openTab("Team");

    fireEvent.click(samSwitch().getByRole("button", { name: "Absent" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep as is" }));

    expect(models.operatorActions.updateAttendance).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks PMCM to reassign a task from its menu, picking from the event roster", () => {
    const models = renderRoleData(operatorView());

    openSelect(screen.getByRole("button", { name: "More for Stage cue check" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Reassign" }));
    chooseSelectOption(screen.getByLabelText("New owner role"), "Stage Director");
    openSelect(screen.getByLabelText("New owner coordinator"));
    const owners = within(screen.getByRole("listbox")).getAllByRole("option").map((option) => option.textContent);
    expect(owners).toEqual(["Anyone in this role", "Sam Cruz · Stage Director"]);
    fireEvent.click(screen.getByRole("option", { name: "Sam Cruz · Stage Director" }));
    fireEvent.change(screen.getByLabelText("Reassignment reason"), { target: { value: "Marco is on the floor" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask PMCM" }));

    expect(models.reassignment.request).toHaveBeenCalledWith("cue", { toOwnerRole: "Stage Director", toOwnerName: "Sam Cruz", reason: "Marco is on the floor" });
  });

  it("can check supplier setup even when the operator is not on ingress", () => {
    const view = operatorView({ supplierStatuses: [supplier({ id: "req_1", supplierName: "Harvest Table" })] });
    expect(canCheckSuppliers(view as never)).toBe(true);

    renderSupplierChecks(view);
    expect(screen.getByText(/Harvest Table/)).toBeTruthy();
  });
});

describe("supplier setup checks", () => {
  const ingressView = (overrides: Record<string, unknown> = {}) => roleView({
    role: "Egress Lead",
    assignment: { ...me, role: "Egress Lead" },
    supplierStatuses: [
      supplier({ id: "req_ok", supplierName: "Harvest Table" }),
      supplier({ id: "req_pending", supplierName: "Pending Florals", assignmentStatus: "pending_confirmation" }),
      supplier({ id: "req_out", supplierName: "Withdrawn Sound", assignmentStatus: "withdrawn" }),
    ],
    ...overrides,
  });

  const writeNote = (text: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Note for PMCM" }));
    fireEvent.change(screen.getByLabelText("Goes with your next update"), { target: { value: text } });
  };

  it("lists only confirmed suppliers to an egress coordinator and passes their note with a dispute from the row's menu", () => {
    const models = renderSupplierChecks(ingressView());

    expect(screen.getByText(/Harvest Table/)).toBeTruthy();
    expect(screen.queryByText(/Pending Florals/)).toBeNull();
    expect(screen.queryByText(/Withdrawn Sound/)).toBeNull();

    writeNote("Generator not running");
    openSelect(screen.getByRole("button", { name: "More for Harvest Table" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Dispute setup" }));

    expect(models.operatorActions.verifySupplier).toHaveBeenCalledWith("req_ok", "disputed", "Generator not running");
    expect(screen.queryByLabelText("Goes with your next update")).toBeNull();
  });

  it("gives each supplier one next step, leads a ready setup with Verify, and folds suppliers that need nothing", () => {
    const models = renderSupplierChecks(ingressView({
      supplierStatuses: [
        supplier({ id: "req_new", supplierName: "Harvest Table", eventDayStatus: "not_started" }),
        supplier({ id: "req_set", supplierName: "Sound Co", eventDayStatus: "set_up_ready" }),
        supplier({ id: "req_ok", supplierName: "Lenshouse", eventDayStatus: "set_up_ready", verificationStatus: "verified" }),
        supplier({ id: "req_done", supplierName: "Florals", eventDayStatus: "done_leaving" }),
      ],
    }));

    const rows = screen.getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^Harvest Table.*Not here yet.*Mark arrived/),
      expect.stringMatching(/^Sound Co.*Set up, not verified.*Verify setup/),
      "Show 2 more · Lenshouse, Florals",
    ]);

    writeNote("Truck at dock 2");
    fireEvent.click(screen.getByRole("button", { name: "Mark arrived" }));
    expect(models.operatorActions.reportSupplierStatus).toHaveBeenCalledWith("req_new", "arrived", "Truck at dock 2");

    fireEvent.click(screen.getByRole("button", { name: "Verify setup" }));
    expect(models.operatorActions.verifySupplier).toHaveBeenCalledWith("req_set", "verified", undefined);
  });

  it("shows a failed check to a coordinator who is not the operator", () => {
    renderSupplierChecks(ingressView(), { supplierError: "Unable to update supplier setup status." });

    expect(screen.getByRole("alert").textContent).toBe("Unable to update supplier setup status.");
  });

  it("gives other roles no supplier checks", () => {
    expect(canCheckSuppliers(roleView({ supplierStatuses: [supplier({ id: "req_ok", supplierName: "Harvest Table" })] }) as never)).toBe(false);
  });
});

function attendanceModel(overrides: Partial<CoordinatorAttendanceFormModel> = {}): CoordinatorAttendanceFormModel {
  const status = overrides.status ?? "pending";
  const canMark = overrides.canMark ?? true;
  return {
    status,
    choices: COORDINATOR_ATTENDANCE_CHOICES,
    canMark,
    windowOpen: true,
    markedAt: null,
    hasAssignment: true,
    replaced: false,
    isDisabled: (choice) => !canMark || choice === status,
    pendingChoice: null,
    pendingChoiceLabel: null,
    busy: false,
    error: null,
    mark: vi.fn(),
    confirm: vi.fn(),
    cancel: vi.fn(),
    ...overrides,
  };
}

function renderAttendance(attendanceForm: CoordinatorAttendanceFormModel) {
  render(<CoordinatorAttendanceControl attendanceForm={attendanceForm} />);
}

describe("coordinator self-attendance window", () => {
  it("offers the marks while the event window is open and shows the pressed state with the mark time", () => {
    const mark = vi.fn();
    // 10:42 UTC is 6:42 PM in Manila; the time shown must be the Philippine time.
    renderAttendance(attendanceModel({ status: "late", markedAt: "2026-06-18T10:42:00Z", mark }));

    expect(screen.getByRole("button", { name: "Late arrival" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Present" }).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByText("Marked Late arrival at 6:42 PM")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Present" }));
  });

  it("replaces the marks with the recorded status as text once the window has closed", () => {
    renderAttendance(attendanceModel({ status: "present", windowOpen: false, canMark: false, markedAt: "2026-06-18T10:42:00Z" }));

    expect(screen.getByText("Marked Present.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Absent" })).toBeNull();
  });

  it("tells the coordinator to contact PMCM when a closed window never recorded attendance", () => {
    renderAttendance(attendanceModel({ windowOpen: false, canMark: false }));

    expect(screen.getByText("Attendance wasn't recorded. Contact PMCM to correct it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Present" })).toBeNull();
  });
});

const issue = (overrides: Record<string, unknown>) => ({ id: "iss", eventId: "evt_1", title: "Issue", description: "", severity: "high", status: "open", affectedArea: "", ownerRole: "", ownerName: "", resolution: "", openedBy: "", createdAt: "", updatedAt: "", ...overrides });

describe("coordinator queues", () => {
  it("keeps the coordinator's own issues on Mine and the rest of the event's on Team, where one in their role can be taken (UAT 10.3)", async () => {
    const takeIssue = vi.fn(async () => undefined);
    renderRoleData(roleView({
      urgentIssues: [
        issue({ id: "mine", title: "Aisle blocked", ownerRole: "Floor Director" }),
        issue({ id: "stage", title: "Mic feedback", ownerRole: "Stage Director", ownerName: "Sam Cruz" }),
      ],
    }), { operator: { takeIssue } });
    expect(screen.getByText("Aisle blocked")).toBeTruthy();
    expect(screen.queryByText("Mic feedback")).toBeNull();
    expect(screen.queryByRole("button", { name: "Resolve" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I'm handling this" }));
    await waitFor(() => expect(takeIssue).toHaveBeenCalledWith("mine"));

    openTab("Team");
    const team = within(screen.getByRole("region", { name: /Other issues on the event/ }));
    expect(team.getByText("Mic feedback")).toBeTruthy();
    expect(team.queryByRole("button", { name: "I'm handling this" })).toBeNull();
  });

  it("lets only the event day operator resolve an issue, and only with a note, or escalate it to PMCM (UAT 10.3)", async () => {
    const resolveIssue = vi.fn(async () => undefined);
    const escalateIssue = vi.fn(async () => undefined);
    renderRoleData(roleView({ isDesignatedOperator: true, urgentIssues: [issue({ id: "crit", title: "Generator down", severity: "critical" })] }), { operator: { resolveIssue, escalateIssue } });
    fireEvent.click(screen.getByRole("button", { name: "Resolve" }));
    const resolve = screen.getByRole("button", { name: "Resolve issue" }) as HTMLButtonElement;
    expect(resolve.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Resolution note"), { target: { value: "Backup generator running" } });
    fireEvent.click(resolve);
    await waitFor(() => expect(resolveIssue).toHaveBeenCalledWith("crit", "Backup generator running"));

    fireEvent.pointerDown(screen.getByRole("button", { name: "More for Generator down" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Escalate to PMCM" }));
    expect(escalateIssue).toHaveBeenCalledWith("crit", "critical", "Generator down");
  });

  it("gives the ingress and egress staff the door roster and the clearance log on Team", () => {
    renderRoleData(roleView({ role: "Ingress and Egress Assistant", canMarkDelegatedAttendance: true, clearanceLogs: [], coordinatorAssignments: [me, { ...sam, attendanceMarkedBy: "Ina Dizon" }] }));
    openTab("Team");
    expect(screen.getByText("Sam Cruz")).toBeTruthy();
    expect(screen.getByText(/marked by Ina Dizon/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Log it" })).toBeTruthy();
  });

  it("logs an asset return with who it belongs to, and lists what was logged (UAT 10.4)", async () => {
    const logClearance = vi.fn(async () => true);
    const actions = { busy: false, error: null, logClearance };
    const logs = [{ id: "c1", eventId: "evt_1", kind: "venue_clearance", item: "Main Hall", belongsTo: "", status: "cleared", notes: "", handledBy: "Ina Dizon", handledByRole: "Ingress and Egress Assistant", createdAt: "2026-10-01T14:00:00.000Z" }];
    render(<CoordinatorClearanceLog roleView={roleView({ role: "Ingress and Egress Assistant", clearanceLogs: logs }) as never} actions={actions as unknown as CoordinatorOperatorActionsModel} />);
    expect(screen.getByText(/Ina Dizon/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Item"), { target: { value: "Raffle prizes" } });
    fireEvent.change(screen.getByLabelText("Belongs to"), { target: { value: "Client" } });
    fireEvent.click(screen.getByRole("button", { name: "Damaged" }));
    fireEvent.click(screen.getByRole("button", { name: "Log it" }));
    await waitFor(() => expect(logClearance).toHaveBeenCalledWith({ kind: "asset_return", item: "Raffle prizes", status: "damaged", belongsTo: "Client" }));
    // A venue area has its own statuses and no owner.
    fireEvent.click(screen.getByRole("button", { name: "Venue area" }));
    expect(screen.queryByLabelText("Belongs to")).toBeNull();
    expect(screen.getByRole("button", { name: "Needs follow-up" })).toBeTruthy();
  });

  it("lists open issues most serious first above the tasks, and keeps resolved ones under Done", () => {
    renderRoleData(roleView({
      tasks: [task({ id: "todo", title: "Aisle sweep" })],
      urgentIssues: [
        issue({ id: "low", title: "Spare chairs", severity: "low", ownerRole: "Floor Director" }),
        issue({ id: "fixed", title: "Mic feedback", status: "resolved", resolution: "Swapped the receiver", ownerRole: "Floor Director" }),
        issue({ id: "crit", title: "Generator down", severity: "critical", affectedArea: "Main Hall", openedBy: "Marco Santos" }),
      ],
    }));

    const headings = screen.getAllByRole("heading").map((heading) => heading.textContent);
    expect(headings).toEqual(["Issues2", "Tasks1"]);
    const issues = within(screen.getByRole("region", { name: /^Issues/ })).getAllByRole("listitem").map((item) => item.textContent ?? "");
    expect(issues[0]).toContain("Generator down");
    expect(issues[1]).toContain("Spare chairs");
    expect(screen.queryByText("Mic feedback")).toBeNull();

    openTab("Done");
    expect(within(screen.getByRole("region", { name: /Resolved issues/ })).getByText("Swapped the receiver")).toBeTruthy();
  });

  it("orders tasks blocked, started, then to do, fills only the first step, and blocks from the menu", () => {
    const models = renderRoleData(roleView({
      tasks: [
        task({ id: "todo", title: "Aisle sweep" }),
        task({ id: "stuck", title: "Stage power", status: "blocked", blockedReason: "Waiting on the venue" }),
        task({ id: "going", title: "Doors", status: "in_progress" }),
      ],
    }));

    const rows = within(screen.getByRole("region", { name: /^Tasks/ })).getAllByRole("listitem");
    expect(rows.map((row) => within(row).getAllByRole("button")[0].textContent)).toEqual(["Unblock", "Mark done", "Start"]);
    expect(screen.getByText("Waiting on the venue")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Unblock" }).dataset.variant).toBe("outline");

    openSelect(screen.getByRole("button", { name: "More for Aisle sweep" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Blocked…" }));
    fireEvent.click(screen.getByRole("button", { name: "Waiting on venue" }));
    expect(models.taskActions.blockTask).toHaveBeenCalledWith("todo", "Waiting on venue");
  });

  it("tells a coordinator who cannot log tasks why", () => {
    renderRoleData(roleView({ tasks: [] }), { taskBlockedReason: "Ask PMCM to update your assignment." });

    expect(screen.getByRole("note").textContent).toBe("Ask PMCM to update your assignment.");
  });

  it("says when nothing is assigned", () => {
    renderRoleData(roleView({ tasks: [] }));

    expect(screen.getByText(/Nothing open for you/)).toBeTruthy();
  });

  it("closes the Log a task panel once the task is saved", async () => {
    const onOpenChange = vi.fn();
    const taskForm = { title: "Stage cue check", setTitle: vi.fn(), role: "Floor Director", setRole: vi.fn(), priority: "normal", setPriority: vi.fn(), notes: "", setNotes: vi.fn(), dueAt: "", setDueAt: vi.fn(), assignToMe: false, setAssignToMe: vi.fn(), roleOptions: ["Floor Director"], blockedReason: null, routesAway: false, busy: false, error: null, submit: vi.fn(async () => true) } as unknown as CoordinatorTaskFormModel;
    render(<CoordinatorTaskSheet taskForm={taskForm} open onOpenChange={onOpenChange} />);

    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Log task" }));

    expect(taskForm.submit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });
});


