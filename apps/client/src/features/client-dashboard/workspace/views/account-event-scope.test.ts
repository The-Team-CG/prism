import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClientPortalBillingView } from "../../billing/views/client-portal-billing-view";
import { ClientEventFileLibrary, ClientFilesView } from "../../files/views/client-files-view";
import { ClientAccountEventPicker } from "./sections/client-account-event-picker";

const milestone = (id: string, label: string, dueDate: string, amount: number, paid: number) => ({
  id, label, dueDate, amount, paid, remaining: amount - paid, status: paid >= amount ? "paid" : "pending", checking: 0, disputed: 0, settledOn: paid >= amount ? "2020-01-01" : null,
});
const statement = (eventId: string, eventName: string, milestones: ReturnType<typeof milestone>[]) => ({
  eventId, eventName, generatedAt: "2026-11-14T00:00:00.000Z", available: true, statementNumber: `BS-${eventId}`,
  billed: milestones.reduce((sum, item) => sum + item.amount, 0), received: 0, refunded: 0, creditHeld: 0,
  balance: milestones.reduce((sum, item) => sum + item.remaining, 0), disputedOnStatement: 0, payTo: [], payToChangedSinceIssued: false, submissions: [], lines: [], milestones,
});

const mocks = vi.hoisted(() => ({
  statements: [] as unknown[],
  workspace: {
    events: [
      { id: "event-a", eventName: "Event A", eventDate: "2026-10-20", status: "planning", venue: "Hall A" },
      { id: "event-b", eventName: "Event B", eventDate: "2026-10-21", status: "completed", venue: "Hall B" },
    ],
    selectedEvent: undefined as { id: string; eventName: string } | undefined,
    selectedEventId: null as string | null,
    setSelectedEventId: vi.fn(),
    state: {
      events: [
        { id: "event-a", eventName: "Event A", eventDate: "2026-10-20", status: "planning", venue: "Hall A", clientPortalStatus: "unlocked" },
        { id: "event-b", eventName: "Event B", eventDate: "2026-10-21", status: "completed", venue: "Hall B", clientPortalStatus: "unlocked" },
      ],
      documents: [
        { id: "doc-a", eventId: "event-a", fileName: "run-of-show.pdf", type: "briefing", status: "approved", uploadedAt: "2026-10-19" },
        { id: "doc-b", eventId: "event-b", fileName: "agreement.pdf", type: "contract", status: "approved", uploadedAt: "2026-10-20" },
      ],
      paymentMilestones: [],
    },
    router: { push: vi.fn(), replace: vi.fn() },
    session: { name: "Client", email: "client@example.test" },
    payments: [], billing: undefined, disputes: [], portalView: "files-all",
  },
}));
vi.mock("@prism/portal-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@prism/portal-query")>()),
  useInvalidate: () => vi.fn(),
  useResource: (resource: { name: string }, eventId: string | null) => {
    if (resource.name === "client.event-stored-files") return { status: "ready", data: [], error: null, refreshing: false };
    if (resource.name === "client.statements-of-account") return { status: "ready", data: mocks.statements, error: null, refreshing: false };
    if (resource.name === "client.account-stored-files") return { status: "ready", data: [], error: null, refreshing: false };
    if (resource.name === "client.account-file-requirements") {
      const items = [{ key: "permit", label: "Venue permit", ownerRole: "client", origin: "custom", status: "missing", required: true, overdue: false }];
      return { status: "ready", data: String(eventId).split(",").map((id) => ({ eventId: id, items: id === "event-a" ? items : [] })), error: null, refreshing: false };
    }
    if (resource.name === "client.event-file-requirements") {
      const items = eventId === "event-a" ? [{ key: "permit", label: "Venue permit", ownerRole: "client", origin: "custom", status: "missing", required: true, overdue: false }] : [];
      return { status: "ready", data: { eventId, items }, error: null, refreshing: false };
    }
    return { status: "pending", data: undefined, error: null, refreshing: false };
  },
}));
vi.mock("../client-workspace-context", () => ({ useClientWorkspace: () => mocks.workspace }));
vi.mock("../shared", async (importOriginal) => ({ ...(await importOriginal<typeof import("../shared")>()), useClientWorkspace: () => mocks.workspace }));

afterEach(() => {
  mocks.workspace.selectedEvent = undefined;
  mocks.workspace.selectedEventId = null;
});

describe("account pages with multiple events", () => {
  it("leads billing with what is due now, then each event with the most overdue first, each linked to pay", () => {
    mocks.statements = [
      statement("event-a", "Event A", [milestone("a1", "Downpayment", "2020-01-01", 100000, 100000), milestone("a2", "Balance", "2020-02-01", 50000, 0)]),
      statement("event-b", "Event B", [milestone("b1", "Downpayment", "2099-01-01", 80000, 0)]),
    ];
    const markup = renderToStaticMarkup(createElement(ClientPortalBillingView));

    expect(markup).not.toContain("Choose an event");
    expect(markup).toContain("Due now");
    expect(markup).toContain("₱50,000");
    expect(markup).toContain("Paid so far");
    expect(markup.indexOf("Event A")).toBeLessThan(markup.indexOf("Event B"));
    expect(markup).toContain('href="/dashboard/events/event-a/billing"');
    expect(markup).toContain('href="/dashboard/events/event-b/billing"');
  });

  it("starts Files with what PMCM needs from upcoming events, what PMCM sent across events, and each event's library", () => {
    const markup = renderToStaticMarkup(createElement(ClientFilesView));
    expect(markup).toContain("PMCM needs from you");
    expect(markup).toContain("Venue permit");
    expect(markup).toContain("From PMCM");
    expect(markup).toContain("run-of-show.pdf");
    expect(markup).toContain("agreement.pdf");
    expect(markup).toContain('href="?event=event-a"');
    expect(markup).toContain('href="?event=event-b"');
  });

  it("shows one event's library with what PMCM still needs and only that event's files", () => {
    const markup = renderToStaticMarkup(createElement(ClientEventFileLibrary, { eventId: "event-a" }));
    expect(markup).toContain("Needed from you");
    expect(markup).toContain("Venue permit");
    expect(markup).toContain("run-of-show.pdf");
    expect(markup).not.toContain("agreement.pdf");
    expect(markup).not.toContain("All events");
  });

  it("links billing to the chosen event instead of a temporary selection", () => {
    const markup = renderToStaticMarkup(createElement(ClientAccountEventPicker, { purpose: "billing", destination: "billing" }));
    expect(markup).toContain('href="/dashboard/events/event-a/billing"');
    expect(markup).toContain('href="/dashboard/events/event-b/billing"');
  });
});
