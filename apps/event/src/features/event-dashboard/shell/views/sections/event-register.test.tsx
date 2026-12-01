/** @vitest-environment jsdom */
import type { ReactElement } from "react";
import { cleanup, fireEvent, render as renderPlain, screen, within } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismCommandInboxItem, PrismEvent, PrismPmcmEventAttention } from "@prism/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard/events",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import { EventRegister } from "./event-register";

/** Cards read their cover through the portal cache; none of these events has a chosen cover, so nothing is fetched. */
const render = (ui: ReactElement) => renderPlain(<PortalQueryProvider actorKey="mys@pmcm.test">{ui}</PortalQueryProvider>);

const events = [
  { id: "evt_a", eventName: "Ayala Summit", clientName: "Ayala", venue: "Makati", eventDate: "2026-11-23", status: "planning", archived: false, clientPortalStatus: "unlocked", proposalClientStatus: "approved" },
  { id: "evt_b", eventName: "Bonifacio Gala", clientName: "BGC", eventDate: "2026-12-12", status: "planning", archived: false, clientPortalStatus: "unlocked", proposalClientStatus: "approved" },
  { id: "evt_c", eventName: "Cruz Reunion", clientName: "Cruz", eventDate: "2026-10-01", status: "completed", archived: true },
  { id: "evt_p", eventName: "Pilar Launch", clientName: "Pilar", eventDate: "2026-11-10", status: "planning", archived: false },
] as PrismEvent[];

function item(id: string, severity: PrismCommandInboxItem["severity"], label: string): PrismCommandInboxItem {
  return { id, kind: "billing", severity, label, description: "", status: "open", eventId: "evt_a", href: `/dashboard/events/evt_a/billing#${id}` };
}

const ayala: PrismPmcmEventAttention = {
  eventId: "evt_a", counts: { critical: 1, warning: 3, attention: 0, info: 0 }, total: 4,
  top: [item("i1", "critical", "Client payment overdue"), item("i2", "warning", "Review client file"), item("i3", "warning", "Answer a billing dispute")],
};

const group = (name: RegExp) => screen.getByRole("heading", { level: 2, name }).closest("section") as HTMLElement;

afterEach(() => { cleanup(); vi.useRealTimers(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-16T04:00:00.000Z")); });

describe("PMCM events by lifecycle stage", () => {
  it("opens an event from its row", () => {
    const onOpenEvent = vi.fn();
    render(<EventRegister events={events} onOpenEvent={onOpenEvent} />);
    const link = screen.getByRole("link", { name: "Ayala Summit" });
    expect(link.getAttribute("href")).toBe("/dashboard/events/evt_a/overview");
    fireEvent.click(link);
    expect(onOpenEvent).toHaveBeenCalledWith("evt_a");
  });

  it("groups open events by stage with when, what is paid and the one thing each needs", () => {
    const attention = new Map([["evt_a", ayala]]);
    const money = new Map([["evt_a", { billed: 865_000, paid: 100_000, checking: 100_000 }], ["evt_b", { billed: 400_000, paid: 400_000, checking: 0 }]]);
    const activity = new Map([["evt_a", { messages: 2, files: 3 }], ["evt_b", { messages: 0, files: 0 }]]);
    render(<EventRegister events={events} data={{ attention, money, activity, viewCounts: { "/dashboard/events": 4 } }} onOpenEvent={() => undefined} />);
    expect(screen.getByRole("tab", { name: /^All events\s*4$/ })).toBeTruthy();

    // Pilar's date has passed but nobody recorded its end: it stays in its stage, first, asking for the close-out.
    const pilar = group(/Briefing & proposal/);
    expect(within(pilar).getByRole("link", { name: "Pilar Launch" })).toBeTruthy();
    expect(within(pilar).getByText("6 days ago")).toBeTruthy();
    expect(within(pilar).getAllByText("Date passed · start the close-out").length).toBeGreaterThan(0);

    // Ayala needs PMCM: its most urgent item and how many more; Bonifacio is paid and has nothing waiting.
    const planning = group(/Pre-planning/);
    expect(within(planning).getByText("in 7 days")).toBeTruthy();
    expect(within(planning).getAllByText("Client payment overdue").length).toBeGreaterThan(0);
    expect(within(planning).getAllByText("+3").length).toBeGreaterThan(0);
    expect(within(planning).getByText("₱100,000 of ₱865,000")).toBeTruthy();
    expect(within(planning).getByText("Paid in full")).toBeTruthy();
    expect(within(planning).getAllByText("On track").length).toBeGreaterThan(0);
    // Unread messages and open file requirements show as small counts, and nothing when both are clear.
    expect(within(planning).getAllByLabelText("2 unread messages").length).toBeGreaterThan(0);
    expect(within(planning).getAllByLabelText("3 open file requirements").length).toBeGreaterThan(0);
    expect(within(planning).queryByLabelText(/0 unread/)).toBeNull();

    // The strip counts each stage and says what it needs.
    const strip = screen.getByRole("group", { name: "Events by stage" });
    expect(within(strip).getByRole("button", { name: /Pre-planning\s*2\s*1 urgent/ })).toBeTruthy();

    // Archived and cancelled events sit folded at the end while open ones are listed.
    const finished = group(/Archived and cancelled/);
    expect(within(finished).queryByRole("link", { name: "Cruz Reunion" })).toBeNull();
    fireEvent.click(within(finished).getByRole("button", { name: "Show 1 event" }));
    expect(within(finished).getByRole("link", { name: "Cruz Reunion" })).toBeTruthy();
  });

  it("narrows the list to one stage from the strip", () => {
    const briefing = { ...events[1], id: "evt_d", eventName: "Dela Cruz Debut", clientPortalStatus: "limited" } as PrismEvent;
    const planning = { ...events[1], clientPortalStatus: "unlocked", proposalClientStatus: "approved" } as PrismEvent;
    render(<EventRegister events={[planning, briefing]} onOpenEvent={() => undefined} />);
    fireEvent.click(within(screen.getByRole("group", { name: "Events by stage" })).getByRole("button", { name: /Pre-planning/ }));
    expect(screen.getByRole("link", { name: "Bonifacio Gala" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Dela Cruz Debut" })).toBeNull();
  });

  it("claims nothing about what is waiting until the Inbox read arrives", () => {
    render(<EventRegister events={events} onOpenEvent={() => undefined} />);
    expect(screen.queryByText("On track")).toBeNull();
    expect(within(group(/Pre-planning/)).getByRole("link", { name: "Ayala Summit" })).toBeTruthy();
  });
});
