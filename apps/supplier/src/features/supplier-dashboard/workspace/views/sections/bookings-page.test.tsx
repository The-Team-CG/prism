/** @vitest-environment jsdom */
import type { ReactElement } from "react";
import { cleanup, fireEvent, render as renderPlain, screen, within } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismSupplierWorkflowWorkspace } from "@prism/types";
import { BookingsPage } from "./bookings-page";
import { BookingPage } from "./booking-page";

/** Cards read a cover through the portal cache; none of these events has a chosen cover, so nothing is fetched. */
const render = (ui: ReactElement) => renderPlain(<PortalQueryProvider actorKey="ops@xperto.test">{ui}</PortalQueryProvider>);

const request = (id: string, over: Record<string, unknown> = {}) => ({
  id, eventId: `evt_${id}`, supplierId: "sup_x", category: "Digital Registration", message: "", status: "selected",
  assignmentStatus: "pending", readinessStatus: "pending", contractReviewStatus: "missing", eventDayStatus: "not_started", ...over,
});
const readiness = (id: string, eventDate: string, over: Record<string, unknown> = {}) => ({
  requestId: id, eventId: `evt_${id}`, eventName: `Event ${id}`, eventDate, quoteStatus: "selected",
  assignmentStatus: "pending", contractStatus: "missing", readinessStatus: "pending", schedule: null, ingressLate: false, ...over,
});
const handlers = {
  onReadinessNoteChange: vi.fn(), onStatusNoteChange: vi.fn(), onConfirmAssignment: vi.fn(), onWithdraw: vi.fn(), onConfirmReadiness: vi.fn(), onSaveContract: vi.fn(),
  onUpdateStatus: vi.fn(), onAcknowledgeSchedule: vi.fn(), onRequestScheduleChange: vi.fn(), onUpdateProgress: vi.fn(), onSubmitCreativeTask: vi.fn(), onDownloadObject: vi.fn(),
};
const workflow = { schedules: [], creativeTasks: [], contracts: [], payables: [
  { id: "p1", eventId: "evt_soon", requestId: "soon", quoteId: "q", label: "Deposit", amount: 100_000, dueDate: "2026-11-20", status: "released", amountReleased: 50_000, remainingBalance: 50_000, history: [], createdAt: "" },
  { id: "p2", eventId: "evt_soon", requestId: "soon", quoteId: "q", label: "Balance", amount: 142_500, dueDate: "2026-11-30", status: "scheduled", amountReleased: 0, remainingBalance: 142_500, history: [], createdAt: "" },
] } as unknown as PrismSupplierWorkflowWorkspace;

function renderPage() {
  const requests = [
    request("later", { assignmentStatus: "confirmed", readinessStatus: "confirmed", contractReviewStatus: "submitted" }),
    request("soon"),
    request("past", { assignmentStatus: "confirmed", readinessStatus: "confirmed", contractReviewStatus: "accepted" }),
  ];
  const board = { items: [
    readiness("later", "2026-12-12", { assignmentStatus: "confirmed", readinessStatus: "confirmed", contractStatus: "submitted",
      schedule: { ingressAt: "2026-12-12T23:00:00.000Z", egressAt: "2026-12-13T12:00:00.000Z", location: "Gate 3", status: "published", revision: 2, acknowledged: true, acknowledgedAt: null, changeRequestNote: null, changeRequestedAt: null } }),
    readiness("soon", "2026-11-23"),
    readiness("past", "2026-10-26", { assignmentStatus: "confirmed", readinessStatus: "confirmed", contractStatus: "accepted" }),
  ] };
  return render(<BookingsPage selectedRequests={requests as never} readinessBoard={board as never} session={{} as never} readinessNotes={{}} statusNotes={{}} workflowWorkspace={workflow} busy={null} {...handlers} />);
}

const section = (name: RegExp) => screen.getByRole("heading", { name }).closest("section") as HTMLElement;

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-16T04:00:00.000Z")); });
afterEach(() => { cleanup(); vi.useRealTimers(); window.history.replaceState(null, "", "/"); });

describe("supplier bookings", () => {
  it("leads with the bookings waiting on the supplier, then this week and later, with finished events folded away", () => {
    renderPage();
    const yours = section(/Needs you/);
    expect(within(yours).getByText("Event soon")).toBeTruthy();
    expect(within(yours).getByText("Confirm your booking")).toBeTruthy();
    expect(within(yours).getByRole("img", { name: "2 of 7 steps done" })).toBeTruthy();
    expect(within(yours).getByText("₱50,000 of ₱242,500 paid")).toBeTruthy();
    expect(within(section(/^Later/)).getByText("Contract awaiting review")).toBeTruthy();
    // A booking whose event has passed is folded under After the event.
    const after = section(/After the event/);
    expect(within(after).queryByText("Event past")).toBeNull();
    fireEvent.click(within(after).getByRole("button", { name: "Show" }));
    expect(within(after).getByText("Event past")).toBeTruthy();
    // The stage strip counts each stage and says what it needs.
    expect(screen.getByRole("button", { name: /To confirm\s*1\s*Needs you/ })).toBeTruthy();
  });

  it("narrows the list to one stage from the strip, and back", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /^Getting ready/ }));
    expect(screen.getByRole("heading", { name: "Getting ready" })).toBeTruthy();
    expect(screen.getByText("Event later")).toBeTruthy();
    expect(screen.queryByText("Event soon")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Getting ready/ }));
    expect(screen.getByText("Event soon")).toBeTruthy();
  });

  it("treats a booking whose event day has passed as finished, not as one to keep PMCM updated on", async () => {
    const { supplierNextStep, splitSupplierNextSteps } = await import("../../model/supplier-next-step");
    const done = { ...readiness("past", "2026-10-26", { assignmentStatus: "confirmed", readinessStatus: "confirmed", contractStatus: "accepted" }), id: "r_past" };
    const coming = { ...readiness("later", "2026-12-12", { assignmentStatus: "confirmed", readinessStatus: "confirmed", contractStatus: "accepted" }), id: "r_later" };
    expect(supplierNextStep(done as never, true)).toMatchObject({ title: "Event finished", owner: "Done" });
    expect(supplierNextStep(coming as never, true)).toMatchObject({ title: "Keep PMCM updated" });
    const steps = splitSupplierNextSteps([done, coming] as never, () => true);
    expect([...steps.yourTurn, ...steps.waiting].map((item) => item.requestId)).toEqual(["later"]);
  });

  it("waits on the client instead of asking for confirmation while the conforme is unsigned", () => {
    const pending = request("pending", { assignmentStatus: "awaiting_conforme" });
    const board = { items: [readiness("pending", "2027-01-20", { assignmentStatus: "awaiting_conforme" })] };
    render(<BookingsPage selectedRequests={[pending] as never} readinessBoard={board as never} session={{} as never} readinessNotes={{}} statusNotes={{}} workflowWorkspace={workflow} busy={null} {...handlers} />);
    expect(screen.getByText("Selected, waiting on the client")).toBeTruthy();
    expect(screen.queryByText("Confirm your booking")).toBeNull();
    expect(screen.queryByRole("button", { name: /Confirm booking|Confirm assignment/ })).toBeNull();
  });

  it("links each booking to its own page", () => {
    renderPage();
    expect(within(section(/Needs you/)).getByRole("link", { name: "Event soon" }).getAttribute("href")).toBe("/dashboard/bookings/soon");
    expect(within(section(/^Later/)).getByRole("link", { name: "Open Event later" }).getAttribute("href")).toBe("/dashboard/bookings/later");
  });

  it("opens a booking as a page: the event, its seven steps, every step as one checklist, the call time and who to meet", () => {
    const requests = [request("later", { assignmentStatus: "confirmed", readinessStatus: "pending", contractReviewStatus: "accepted" })];
    const board = { items: [readiness("later", "2026-12-12", { assignmentStatus: "confirmed", contractStatus: "accepted",
      schedule: { ingressAt: "2026-12-12T06:00:00.000Z", egressAt: "2026-12-12T15:00:00.000Z", location: "Gate 3", status: "published", revision: 2, acknowledged: true, acknowledgedAt: null, changeRequestNote: null, changeRequestedAt: null } })],
      pmcmContacts: [{ eventId: "evt_later", coordinatorName: "Marco Santos" }, { eventId: "evt_other", coordinatorName: "Not on this event" }] };
    render(<BookingPage bookingId="later" selectedRequests={requests as never} quoteByRequest={new Map()} readinessBoard={board as never} readinessNotes={{}} statusNotes={{}} workflowWorkspace={workflow} busy={null} {...handlers} />);

    expect(screen.getByRole("heading", { level: 1, name: "Event later" })).toBeTruthy();
    const track = screen.getByRole("region", { name: "Where this booking is" });
    expect(within(track).getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step")?.textContent).toContain("Ready");
    fireEvent.click(screen.getByRole("button", { name: "Confirm readiness" }));
    expect(handlers.onConfirmReadiness).toHaveBeenCalledWith(expect.objectContaining({ id: "later" }));
    const callTime = section(/Call time/);
    expect(within(callTime).getByText(/Gate 3/)).toBeTruthy();
    expect(within(callTime).getByText("Marco Santos")).toBeTruthy();
    expect(within(callTime).queryByText("Not on this event")).toBeNull();
  });

  it("lets the supplier withdraw from a booking only with a reason, and a referral needs both name and contact (UAT 8.9)", () => {
    const requests = [request("later", { assignmentStatus: "confirmed" })];
    render(<BookingPage bookingId="later" selectedRequests={requests as never} quoteByRequest={new Map()} readinessBoard={{ items: [readiness("later", "2026-12-12")] } as never} readinessNotes={{}} statusNotes={{}} workflowWorkspace={workflow} busy={null} {...handlers} />);

    fireEvent.click(screen.getByRole("button", { name: "Withdraw from this event" }));
    const dialog = within(screen.getByRole("dialog", { name: "Withdraw from this event" }));
    fireEvent.change(dialog.getByLabelText("Replacement supplier (optional)"), { target: { value: "Lumina Lights" } });
    fireEvent.change(dialog.getByLabelText("Reason for withdrawing"), { target: { value: "Crew illness" } });
    fireEvent.click(dialog.getByRole("button", { name: "Withdraw and alert PMCM" }));
    expect(dialog.getByRole("alert").textContent).toMatch(/both the name and the contact/);
    expect(handlers.onWithdraw).not.toHaveBeenCalled();

    fireEvent.change(dialog.getByLabelText("Their contact number or email"), { target: { value: "0917 555 0101" } });
    fireEvent.click(dialog.getByRole("button", { name: "Withdraw and alert PMCM" }));
    expect(handlers.onWithdraw).toHaveBeenCalledWith(
      expect.objectContaining({ id: "later" }),
      { reason: "Crew illness", referralName: "Lumina Lights", referralContact: "0917 555 0101", sameRate: true },
    );
  });

  it("says plainly when a booking link is not one of the supplier's", () => {
    render(<BookingPage bookingId="someone-else" selectedRequests={[]} quoteByRequest={new Map()} readinessBoard={null} readinessNotes={{}} statusNotes={{}} workflowWorkspace={null} busy={null} {...handlers} />);
    expect(screen.getByText(/isn't one of yours/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "All bookings" }).getAttribute("href")).toBe("/dashboard/bookings");
  });

  it("does a one-tap step straight from the card, and shows where and when to arrive", () => {
    renderPage();
    fireEvent.click(within(section(/Needs you/)).getByRole("button", { name: "Confirm booking" }));
    expect(handlers.onConfirmAssignment).toHaveBeenCalledWith(expect.objectContaining({ id: "soon" }));

    // A booking waiting on PMCM still says when and where to arrive.
    expect(within(section(/^Later/)).getByText(/^Arrive .* · Gate 3$/)).toBeTruthy();
  });
});
