/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PrismEventStageChecklist, PrismEvent, PrismPaymentMilestone } from "@prism/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/events/evt_1",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { EventWorkspaceOverview } from "./event-overview";

const event = { id: "evt_1", inquiryId: "inq_1", eventName: "HIMAP Year End Party", clientName: "Ana Reyes", eventDate: "2099-12-11", status: "planning", clientPortalStatus: "unlocked", guestAccessCode: "HIMAP-YEAR-REND" } as PrismEvent;

const readinessAt = (lifecycleStage: PrismEventStageChecklist["lifecycleStage"], checklist: PrismEventStageChecklist["checklist"]): PrismEventStageChecklist => ({
  eventId: "evt_1",
  lifecycleStage,
  checklist,
  track: { acceptedAt: "2099-09-02T02:00:00.000Z", proposalApprovedAt: "2099-09-30T02:00:00.000Z", conformeSignedAt: null, endedAt: null },
});

const handlers = { onStartEventDay: vi.fn(), onRunCompliance: vi.fn(), onOpenTab: vi.fn() };
const checklist = () => screen.getByRole("heading", { level: 2, name: /Before onsite|To get the conforme signed/ }).closest("section") as HTMLElement;

afterEach(() => cleanup());

describe("EventWorkspaceOverview", () => {
  it("lists what finishes the stage, leads with the most urgent step, and says what moves the event on", () => {
    const readiness = readinessAt("planning", [
      { key: "billing", label: "Balance ₱604,800", detail: "Due Dec 4 · 2 days late", status: "late", targetTab: "billing" },
      { key: "run-sheet", label: "Run sheet", detail: "Not started", status: "todo", targetTab: "live-ops" },
      { key: "suppliers", label: "Suppliers booked", detail: "5 suppliers booked", status: "done", targetTab: "suppliers" },
    ]);
    const milestones = [
      { id: "m1", label: "Downpayment", amount: 604_800, amountPaid: 604_800, remainingBalance: 0, dueDate: "2099-10-19" },
      { id: "m2", label: "Balance", amount: 604_800, amountPaid: 0, remainingBalance: 604_800, dueDate: "2099-12-04" },
    ] as PrismPaymentMilestone[];
    render(<EventWorkspaceOverview event={event} stageChecklist={readiness} canStartEventDay={false} busy={false} milestones={milestones} {...handlers} />);

    const list = checklist();
    expect(within(list).getByText("1 of 3 done")).toBeTruthy();
    // The late balance carries the one filled button; later steps get plain ones; finished steps just say done.
    expect(within(list).getByRole("link", { name: "Open billing" }).className).toContain("bg-primary");
    expect(within(list).getByRole("link", { name: "Build run sheet" }).getAttribute("href")).toBe("/dashboard/events/evt_1/live-ops");
    expect(within(list).getByLabelText("Done")).toBeTruthy();
    expect(within(list).getByText(/on the event day/)).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Where this event is" })).getAllByRole("listitem").find((item) => item.getAttribute("aria-current") === "step")?.textContent).toContain("Pre-planning");
    expect(screen.getByText("₱604,800")).toBeTruthy();
    expect(screen.getByText("Balance ₱604,800 due Dec 4, 2099")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy guest code HIMAP-YEAR-REND" })).toBeTruthy();
    // The client's briefing is theirs to send; PMCM is never offered to submit it.
    expect(screen.queryByRole("button", { name: /submit briefing/i })).toBeNull();
  });

  it("opens the event's conforme from the conforme step", () => {
    const onOpenConforme = vi.fn();
    const readiness = readinessAt("conforme", [
      { key: "proposal-approved", label: "Proposal approved", detail: "Approved Sep 30", status: "done", targetTab: "briefing" },
      { key: "conforme-sent", label: "Conforme", detail: "Prepare it from the approved proposal, sign it and send it", status: "todo", targetTab: "overview" },
      { key: "client-signature", label: "Client signature", detail: "After you send the conforme", status: "later", targetTab: "overview" },
    ]);
    render(<EventWorkspaceOverview event={event} stageChecklist={readiness} canStartEventDay={false} busy={false} onOpenConforme={onOpenConforme} {...handlers} />);

    fireEvent.click(within(checklist()).getByRole("button", { name: "Prepare conforme" }));
    expect(onOpenConforme).toHaveBeenCalledTimes(1);
    expect(within(checklist()).queryByRole("button", { name: "Open conforme" })).toBeNull();
  });

  it("reminds the client to sign once the conforme is out, loudest when it has waited too long", () => {
    const onRemindConforme = vi.fn();
    const readiness = readinessAt("conforme", [
      { key: "conforme-sent", label: "Conforme signed and sent", detail: "Sent Nov 20", status: "done", targetTab: "overview" },
      { key: "client-signature", label: "Client signature", detail: "Waiting 6 days", status: "late", targetTab: "overview" },
    ]);
    render(<EventWorkspaceOverview event={event} stageChecklist={readiness} canStartEventDay={false} busy={false} onOpenConforme={vi.fn()} onRemindConforme={onRemindConforme} {...handlers} />);

    const remind = within(checklist()).getByRole("button", { name: "Remind client" });
    expect(remind.className).toContain("bg-primary");
    fireEvent.click(remind);
    expect(onRemindConforme).toHaveBeenCalledTimes(1);
  });

  it("asks for the close-out when the date has passed without an end, and lists what else waits on the event", () => {
    const readiness = readinessAt("planning", [
      { key: "run-sheet", label: "Run sheet", detail: "Not started", status: "todo", targetTab: "live-ops" },
    ]);
    const glance = {
      todayKey: "2099-12-20",
      attention: { eventId: "evt_1", counts: { critical: 0, warning: 1, attention: 0, info: 0 }, total: 1, top: [
        { id: "pay", kind: "billing", severity: "warning", label: "Check a ₱1,000 payment the client reported", description: "", status: "open", createdAt: "2099-12-18T02:00:00.000Z", href: "/dashboard/finance" },
      ] },
    } as never;
    render(<EventWorkspaceOverview event={{ ...event, eventDate: "2099-12-11", archived: false }} stageChecklist={readiness} canStartEventDay={false} busy={false} glance={glance} {...handlers} />);

    expect(screen.getByRole("heading", { name: "The event date has passed" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Start close-out" }).getAttribute("href")).toBe("/dashboard/events/evt_1/closure");
    const waiting = screen.getByRole("heading", { name: "Also waiting on you" }).closest("section") as HTMLElement;
    expect(within(waiting).getByRole("link", { name: "Check a ₱1,000 payment the client reported" }).getAttribute("href")).toBe("/dashboard/finance");
  });
});
