/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismCoordinatorAssignment, PrismEvent } from "@prism/types";
import { openSelect } from "../../../../../test-utils/radix-select";
import { CoordinatorAssignmentsPage } from "./coordinator-assignments-page";

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-02T01:00:00Z")); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

const assignment = (id: string, eventId: string, over: Partial<PrismCoordinatorAssignment> = {}) =>
  ({ id, eventId, coordinatorName: "Anthony Torres", role: "General Coordinator", status: "acknowledged", doubleBookingWarning: false, ...over }) as PrismCoordinatorAssignment;
const events = [
  { id: "evt_today", eventName: "Robinsons Awards", eventDate: "2026-12-02", venue: "Marriott" },
  { id: "evt_himap", eventName: "HIMAP Party", eventDate: "2026-12-11", venue: "Shangri-La" },
  { id: "evt_ayala", eventName: "Ayala Summit", eventDate: "2027-01-11", venue: "Ayala Triangle" },
  { id: "evt_cebu", eventName: "Cebu Pilots Ball", eventDate: "2026-11-12" },
] as PrismEvent[];

function renderPage() {
  const props = { onAnswer: vi.fn(), onWithdraw: vi.fn(), onOpenEvent: vi.fn() };
  render(
    <CoordinatorAssignmentsPage
      assignments={[
        assignment("a_today", "evt_today", { attendanceStatus: "present" }),
        assignment("a_himap", "evt_himap"),
        assignment("a_ayala", "evt_ayala", { status: "assigned" }),
        assignment("a_cebu", "evt_cebu", { attendanceStatus: "present" }),
      ]}
      events={events}
      busy={false}
      error={null}
      {...props}
    />,
  );
  return props;
}

describe("coordinator Assignments", () => {
  it("leads with what needs an answer, confirms it in one tap, and asks why before declining", () => {
    const props = renderPage();

    expect(screen.getByText("3 coming up · 1 worked · present at every one")).toBeTruthy();
    const waiting = within(screen.getByRole("region", { name: /Needs you/ }));
    expect(waiting.getByText("Ayala Summit")).toBeTruthy();
    expect(waiting.getByRole("region", { name: "Ayala Summit progress" }).querySelector("[aria-current=step]")?.textContent).toContain("Confirmed");

    fireEvent.click(waiting.getByRole("button", { name: "Confirm" }));
    expect(props.onAnswer).toHaveBeenCalledWith({ eventId: "evt_ayala", assignmentId: "a_ayala" }, "acknowledged");

    fireEvent.click(waiting.getByRole("button", { name: "Decline" }));
    const dialog = within(screen.getByRole("dialog", { name: "Decline this assignment?" }));
    fireEvent.change(dialog.getByLabelText("Why you are declining"), { target: { value: "Out of town" } });
    fireEvent.click(dialog.getByRole("button", { name: "Decline" }));
    expect(props.onAnswer).toHaveBeenLastCalledWith({ eventId: "evt_ayala", assignmentId: "a_ayala" }, "declined", "Out of town");
  });

  it("keeps Withdraw in a confirmed event's menu, warning inside 48 hours, and folds past events", () => {
    const props = renderPage();

    const coming = within(screen.getByRole("region", { name: /Coming up/ }));
    expect(coming.getAllByText(/^(Robinsons Awards|HIMAP Party)$/).map((name) => name.textContent)).toEqual(["Robinsons Awards", "HIMAP Party"]);
    openSelect(coming.getByRole("button", { name: "More for Robinsons Awards" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Withdraw…" }));
    const dialog = within(screen.getByRole("dialog", { name: "Withdraw from this event?" }));
    expect(dialog.getByText(/within 48 hours of the event/)).toBeTruthy();
    fireEvent.change(dialog.getByLabelText("Why you are withdrawing"), { target: { value: "Fever" } });
    fireEvent.click(dialog.getByRole("button", { name: "Withdraw" }));
    expect(props.onWithdraw).toHaveBeenCalledWith({ eventId: "evt_today", assignmentId: "a_today" }, "Fever");

    expect(screen.getByText("Past events").closest("details")?.open).toBe(false);
  });
});
