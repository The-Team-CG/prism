/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../account", () => ({ SupplierTwoStepSuggestion: () => null }));

import { DashboardPage } from "./dashboard-page";

const item = (id: string, over: Record<string, unknown>) => ({
  id: `r_${id}`, requestId: id, eventId: `evt_${id}`, eventName: `Event ${id}`, category: "Lights and Sound", quoteStatus: "selected",
  assignmentStatus: "confirmed", contractStatus: "accepted", readinessStatus: "confirmed", schedule: null, ingressLate: false, concerns: [], priority: "info", ...over,
});
const schedule = (ingressAt: string, location: string) => ({ ingressAt, egressAt: ingressAt, location, status: "published", revision: 1, acknowledged: true, acknowledgedAt: null, changeRequestNote: null, changeRequestedAt: null });

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-12-02T00:00:00.000Z")); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("supplier Today", () => {
  it("leads with today's call times, puts a payout PMCM is late on first, and folds what waits on PMCM", () => {
    const board = { generatedAt: "2026-12-02T00:00:00.000Z", pmcmContacts: [], items: [
      item("late", { eventDate: "2026-12-02", schedule: schedule("2026-12-01T23:00:00.000Z", "Glorietta") }),
      item("early", { eventDate: "2026-12-02", schedule: schedule("2026-12-01T21:00:00.000Z", "Nuvali") }),
      item("confirm", { eventDate: "2027-01-11", assignmentStatus: "pending" }),
      item("waiting", { eventDate: "2027-01-26", assignmentStatus: "awaiting_conforme" }),
    ] };
    const workflow = { schedules: [], contracts: [], creativeTasks: [], payables: [
      { id: "p1", eventId: "evt_past", requestId: "past", quoteId: "q", label: "Balance", amount: 76_000, dueDate: "2026-11-19", status: "scheduled", amountReleased: 0, remainingBalance: 76_000, history: [], createdAt: "" },
    ] };
    render(<DashboardPage readinessBoard={board as never} quoteByRequest={new Map()} workspace={{ quoteRequests: [], supplierQuotes: [] } as never} workflowWorkspace={workflow as never} supplierName="Torres Lights" refreshing={false} onRefresh={vi.fn()} />);

    const today = screen.getByRole("region", { name: "Your events today" });
    const calls = within(today).getAllByRole("link").filter((link) => link.textContent?.startsWith("Arrive"));
    expect(calls.map((link) => link.textContent)).toEqual(["Arrive 5:00 AMEvent earlyNuvali", "Arrive 7:00 AMEvent lateGlorietta"]);

    const todo = screen.getByRole("heading", { name: /To do/ }).closest("section") as HTMLElement;
    const rows = within(todo).getAllByRole("listitem");
    expect(rows[0].textContent).toContain("PMCM's payment is late");
    expect(rows[0].textContent).toContain("13 days late");
    expect(within(todo).getByText("Confirm your booking")).toBeTruthy();
    expect(within(todo).queryByText("Selected, waiting on the client")).toBeNull();
    expect(screen.getByText("With PMCM").closest("details")?.open).toBe(false);
  });
});
