/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { PrismCommandInboxItem, PrismPmcmCommandInbox } from "@prism/types";
import { EventCommandInbox } from "./event-command-inbox";

const decisions = vi.hoisted(() => ({
  approve: vi.fn(),
  decline: vi.fn(),
  retryStep: vi.fn(),
}));
vi.mock("../../decide-suggestion/data/suggestion-decision-repository", () => ({ suggestionDecisionRepository: decisions }));

const EMPTY_INBOX: PrismPmcmCommandInbox = {
  generatedAt: "2026-01-01T00:00:00.000Z",
  summary: { activeEvents: 0, pendingInquiries: 0, pendingApprovals: 0 },
  page: { index: 0, size: 10, hasMore: false },
  counts: { critical: 0, warning: 0, attention: 0, info: 0 },
  items: [],
};

describe("EventCommandInbox — render states", () => {
  it("shows the loading panel while inbox is null and load has not failed", () => {
    render(<EventCommandInbox inbox={null} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);
    expect(screen.getByText("Loading command inbox…")).toBeTruthy();
    expect(screen.queryByText("No pending actions")).toBeNull();
    expect(screen.queryByText("Couldn't load the command inbox")).toBeNull();
  });

  it("shows the error panel when load has failed", () => {
    render(<EventCommandInbox inbox={null} onRefresh={() => {}} onPageChange={() => {}} loadFailed={true} />);
    expect(screen.getByText("Couldn't load the command inbox")).toBeTruthy();
    expect(screen.queryByText("Loading command inbox…")).toBeNull();
  });

  it("shows the true empty-state panel once inbox has loaded with no items", () => {
    render(<EventCommandInbox inbox={EMPTY_INBOX} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);
    expect(screen.getByText("No pending actions")).toBeTruthy();
    expect(screen.queryByText("Loading command inbox…")).toBeNull();
  });

  it("opens an item beside the list with its owning area and the one action that does it", () => {
    const item = {
      id: "addendum-1", kind: "addendum" as const, severity: "attention" as const,
      label: "Client addendum awaiting countersignature", eventName: "Gala", eventId: "evt_gala",
      description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z", href: "/events/event-1/addenda/addendum-1",
    };

    render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, items: [item] }} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);

    fireEvent.click(screen.getByRole("button", { name: /Client addendum awaiting countersignature/ }));
    const panel = screen.getByRole("dialog", { name: item.label });
    expect(within(panel).getByText("Addenda")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "Review addendum" }).getAttribute("href")).toBe(item.href);
    expect(within(panel).getByRole("link", { name: "Open event" }).getAttribute("href")).toBe("/dashboard/events/evt_gala/overview");
  });

  it("moves only to available inbox pages", () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <EventCommandInbox inbox={{ ...EMPTY_INBOX, page: { index: 0, size: 10, hasMore: true } }} onRefresh={() => {}} onPageChange={onPageChange} loadFailed={false} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalledWith(1);

    rerender(
      <EventCommandInbox inbox={{ ...EMPTY_INBOX, page: { index: 100, size: 10, hasMore: false } }} onRefresh={() => {}} onPageChange={onPageChange} loadFailed={false} />,
    );
    expect((screen.getByRole("button", { name: "Next page" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(onPageChange).toHaveBeenCalledWith(99);
  });

  it("groups work by when it is due, narrows to blockers or money, and keeps updates folded", () => {
    const base = { description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z" };
    render(
      <EventCommandInbox
        inbox={{
          ...EMPTY_INBOX,
          page: { index: 0, size: 4, hasMore: true },
          counts: { critical: 1, warning: 1, attention: 1, info: 1 },
          items: [
            { ...base, id: "u1", kind: "billing", severity: "critical", label: "Payment overdue", eventName: "Gala", dueAt: "2026-01-02T01:00:00.000Z", href: "/billing" },
            { ...base, id: "w1", kind: "coordinator", severity: "warning", label: "Assignment needs confirmation", eventName: "Gala", href: "/staff" },
            { ...base, id: "a1", kind: "inquiry", severity: "attention", label: "Review new inquiry" },
            { ...base, id: "i1", kind: "floorplan", severity: "info", label: "Prepare official floorplan", href: "/floor" },
          ],
        }}
        onRefresh={() => {}}
        onPageChange={() => {}}
        loadFailed={false}
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(headings).toEqual(["Overdue · 1", "No due date · 2", "Updates and reference · 1"]);
    expect(screen.queryByText("Blocker")).toBeNull();
    expect(screen.queryByText("Prepare official floorplan")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /^Blockers/ }));
    expect(screen.getAllByTestId("command-inbox-row")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /^Money/ }));
    expect(screen.getByRole("button", { name: /Payment overdue/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Review new inquiry/ })).toBeNull();
  });

  it("collapses repeated items of the same kind into one expandable row", () => {
    const overdue = (id: string, eventName: string) => ({
      id, kind: "billing" as const, severity: "critical" as const, label: "Payment milestone overdue", eventName,
      description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z", href: `/billing/${id}`,
    });
    render(
      <EventCommandInbox
        inbox={{ ...EMPTY_INBOX, counts: { critical: 3, warning: 0, attention: 0, info: 0 }, items: [overdue("b1", "Gala"), overdue("b2", "Gala"), overdue("b3", "Summit")] }}
        onRefresh={() => {}}
        onPageChange={() => {}}
        loadFailed={false}
      />,
    );
    const cluster = screen.getByTestId("command-inbox-cluster");
    expect(cluster.textContent).toContain("3 × Payment milestone overdue");
    expect(cluster.textContent).toContain("across 2 events");
    fireEvent.click(within(cluster).getByRole("button", { name: /3 × Payment milestone overdue/ }));
    expect(within(cluster).getAllByTestId("command-inbox-row")).toHaveLength(3);
  });

  it("puts P.R.I.S.M suggestions first under Needs your OK and decides them from the panel", async () => {
    const suggestion: PrismCommandInboxItem = {
      id: "suggestion:aip_1", kind: "suggestion", severity: "warning", label: "Replace Golden Spoon", description: "Golden Spoon withdrew from Catering.",
      status: "pending", eventId: "evt_1", eventName: "Tan Corporate Gala", dueAt: "2026-01-02T09:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z",
      suggestion: {
        topic: "replacement",
        about: null,
        evidence: null,
        why: "Golden Spoon withdrew from Catering. P.R.I.S.M ranked Hapag Kitchen as the best replacement for this event.",
        decideBy: "2026-01-02T09:00:00.000Z",
        steps: [
          { step: 0, label: "Ask Hapag Kitchen for a quote", message: { recipient: "Hapag Kitchen", channels: "Email and Viber", text: "PMCM requested a Catering quote from you." } },
          { step: 1, label: "Ask Lumen Catering for a quote", message: null },
        ],
      },
    };
    const onRefresh = vi.fn();
    const inbox = {
      ...EMPTY_INBOX,
      counts: { critical: 0, warning: 1, attention: 1, info: 0 },
      items: [suggestion, { id: "a1", kind: "inquiry" as const, severity: "attention" as const, label: "Review new inquiry", description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z" }],
    };
    decisions.approve.mockResolvedValueOnce({ id: "aip_1", status: "approved", runs: [
      { step: 0, kind: "request_supplier_quote", label: "Ask Hapag Kitchen for a quote", status: "done", error: null, finishedAt: null },
      { step: 1, kind: "request_supplier_quote", label: "Ask Lumen Catering for a quote", status: "skipped", error: null, finishedAt: null },
    ] });
    render(<EventCommandInbox inbox={inbox} onRefresh={onRefresh} onPageChange={() => {}} loadFailed={false} />);

    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Needs your OK · 1", "No due date · 1"]);
    fireEvent.click(screen.getByRole("button", { name: /Replace Golden Spoon/ }));
    expect(screen.getByText(/ranked Hapag Kitchen as the best replacement/)).toBeTruthy();
    expect(screen.getByText("PMCM requested a Catering quote from you.")).toBeTruthy();

    fireEvent.click(screen.getByRole("checkbox", { name: "Ask Lumen Catering for a quote" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, do it" }));
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
    expect(decisions.approve).toHaveBeenCalledWith("aip_1", [1]);
  });

  it("lays out what P.R.I.S.M noticed: risk reasons with the level change, and the areas a change likely touches", () => {
    const base = { kind: "suggestion" as const, severity: "attention" as const, description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z" };
    const risk: PrismCommandInboxItem = {
      ...base, id: "suggestion:aip_risk", label: "Risk level should be High",
      suggestion: {
        topic: "risk", about: null, why: "Petal & Stem withdrew.", decideBy: null,
        evidence: { kind: "risk", fromLevel: "medium", level: "high", reasons: ["Petal & Stem withdrew from Styling and no replacement is booked", "1 open high risk in Rules & compliance"] },
        steps: [{ step: 0, label: "Raise the risk level from Medium to High", message: null }],
      },
    };
    const change: PrismCommandInboxItem = {
      ...base, id: "suggestion:aip_change", label: "Client asked for a change: Start 30 minutes later",
      suggestion: {
        topic: "change", about: null, why: "This kind of change usually affects billing, suppliers and coordinators.", decideBy: null,
        evidence: {
          kind: "change", title: "Start 30 minutes later", impacts: { billing: true, supplier: true, coordinator: true, floorplan: false }, frozen: false,
          suppliers: [{ name: "Casa Mesa Catering", category: "Catering" }], unpaid: [{ label: "Balance", remaining: 445200, dueAt: "2026-12-18T02:00:00.000Z" }],
        },
        steps: [{ step: 0, label: "Start reviewing the change", message: null }],
      },
    };
    render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, items: [risk, change] }} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);

    fireEvent.click(screen.getByRole("button", { name: /Risk level should be High/ }));
    expect(screen.getByText("1 open high risk in Rules & compliance")).toBeTruthy();
    expect(screen.getByLabelText("Risk level from Medium to High")).toBeTruthy();
    expect(screen.queryByText("Petal & Stem withdrew.")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Start 30 minutes later/ }));
    expect(screen.getAllByTestId("change-impact-area").map((area) => area.getAttribute("aria-label"))).toEqual([
      "Billing: likely affected", "Suppliers: likely affected", "Coordinators: likely affected", "Floor plan: not likely affected",
    ]);
    expect(screen.getByRole("cell", { name: "Casa Mesa Catering" })).toBeTruthy();
    expect(screen.getAllByText("₱445,200").length).toBeGreaterThan(0);
  });

  it("lets PMCM change the areas a change likely touches before saying yes, and sends the ones ticked", async () => {
    const change: PrismCommandInboxItem = {
      id: "suggestion:aip_change", kind: "suggestion", severity: "attention", label: "Client asked for a change: Start 30 minutes later", description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z",
      suggestion: {
        topic: "change", about: null, why: "", decideBy: null,
        evidence: { kind: "change", title: "Start 30 minutes later", impacts: { billing: true, supplier: true, coordinator: true, floorplan: false }, frozen: false, suppliers: [], unpaid: [] },
        steps: [{ step: 0, label: 'Start reviewing "Start 30 minutes later" with billing, suppliers and coordinators ticked as likely affected', message: null }],
      },
    };
    decisions.approve.mockResolvedValueOnce({ id: "aip_change", status: "approved", runs: [] });
    render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, items: [change] }} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);

    fireEvent.click(screen.getByRole("button", { name: /Start 30 minutes later/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Billing is likely affected" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Floor plan is likely affected" }));
    expect(screen.getByText('Start reviewing "Start 30 minutes later" with suppliers, coordinators and the floor plan ticked as likely affected')).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yes, do it" }));

    await waitFor(() => expect(decisions.approve).toHaveBeenCalledWith("aip_change", [], { billing: false, supplier: true, coordinator: true, floorplan: true }));
  });

  it("lists a supplier's repeat problems and PARE's ranked replacements, and says what a supplier suggestion is about", () => {
    const base = { kind: "suggestion" as const, severity: "attention" as const, description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z" };
    const problems: PrismCommandInboxItem = {
      ...base, id: "suggestion:aip_problems", label: "Hapag Kitchen keeps having problems",
      suggestion: {
        topic: "repeat_problems", about: "Supplier · Hapag Kitchen", why: "Hapag Kitchen had 3 problems.", decideBy: null,
        evidence: { kind: "repeat_problems", supplierName: "Hapag Kitchen", category: "Catering", incidents: [{ kind: "no_show", eventName: "Year-end Gala", at: "2026-11-28T10:00:00.000Z" }, { kind: "late", eventName: null, at: "2026-11-10T01:00:00.000Z" }] },
        steps: [{ step: 0, label: "Note the repeat problems on Hapag Kitchen's record", message: null }],
      },
    };
    const replacement: PrismCommandInboxItem = {
      ...base, id: "suggestion:aip_pare", label: "Replace Sound Co", eventName: "Tan Gala",
      suggestion: {
        topic: "replacement", about: null, why: "Sound Co withdrew.", decideBy: null,
        evidence: { kind: "replacement", withdrawn: { supplierName: "Sound Co", category: "Technicals" }, candidates: [
          { supplierName: "LumaPro", tier: "tier_1", reliability: 0.92, priorPmcmEvents: 4, reason: "On time at 4 PMCM events" },
          { supplierName: "Echo", tier: "tier_2", reliability: 0.8, priorPmcmEvents: 1, reason: "Closest to budget" },
        ] },
        steps: [{ step: 0, label: "Ask LumaPro for a quote", message: null }],
      },
    };
    render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, items: [problems, replacement] }} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);

    expect(screen.getByRole("button", { name: /Hapag Kitchen keeps having problems/ }).textContent).toContain("Supplier · Hapag Kitchen");
    fireEvent.click(screen.getByRole("button", { name: /Hapag Kitchen keeps having problems/ }));
    expect(screen.getByText("Didn't show up")).toBeTruthy();
    expect(screen.getByText("Year-end Gala")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Replace Sound Co/ }));
    expect(screen.getByText("1. LumaPro")).toBeTruthy();
    expect(screen.getByText("92% reliable · 4 PMCM events · tier 1")).toBeTruthy();
    expect(screen.getByText("Closest to budget")).toBeTruthy();
  });

  it("asks why when a suggestion is put off, and offers a retry when a step fails", async () => {
    const suggestion: PrismCommandInboxItem = {
      id: "suggestion:aip_2", kind: "suggestion", severity: "attention", label: "Replace Bright Sound", description: "", status: "pending", createdAt: "2026-01-01T00:00:00.000Z",
      suggestion: { topic: "replacement", about: null, evidence: null, why: "", decideBy: null, steps: [{ step: 0, label: "Ask LumaPro for a quote", message: null }] },
    };
    const onRefresh = vi.fn();
    const view = render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, items: [suggestion] }} onRefresh={onRefresh} onPageChange={() => {}} loadFailed={false} />);

    decisions.decline.mockResolvedValueOnce({ id: "aip_2", status: "rejected", runs: [] });
    fireEvent.click(screen.getByRole("button", { name: /Replace Bright Sound/ }));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Not now" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Wrong supplier" }));
    await waitFor(() => expect(decisions.decline).toHaveBeenCalledWith("aip_2", "wrong_supplier"));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    view.unmount();

    render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, items: [suggestion] }} onRefresh={onRefresh} onPageChange={() => {}} loadFailed={false} />);
    const failedRun = { step: 0, kind: "request_supplier_quote", label: "Ask LumaPro for a quote", status: "failed", error: "Selected suppliers already have active quote requests", finishedAt: null };
    decisions.approve.mockResolvedValueOnce({ id: "aip_2", status: "approved", runs: [failedRun] });
    decisions.retryStep.mockResolvedValueOnce({ id: "aip_2", status: "approved", runs: [{ ...failedRun, status: "done", error: null }] });
    fireEvent.click(screen.getByRole("button", { name: /Replace Bright Sound/ }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, do it" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Ask LumaPro for a quote didn't go through: Selected suppliers already have active quote requests");
    expect(onRefresh).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(decisions.retryStep).toHaveBeenCalledWith("aip_2", 0));
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(2));
  });

  it("folds what P.R.I.S.M did on its own under Done for you today", () => {
    const done: PrismCommandInboxItem = {
      id: "done-for-you:sug_1", kind: "done_for_you", severity: "info", label: "Remind Hapag Kitchen to send their Catering quote",
      description: "P.R.I.S.M did this on its own.", status: "done", eventName: "Tan Corporate Gala", createdAt: "2026-01-01T00:00:00.000Z",
    };
    render(<EventCommandInbox inbox={{ ...EMPTY_INBOX, counts: { critical: 0, warning: 0, attention: 0, info: 1 }, items: [done] }} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);

    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Done for you today · 1"]);
    expect(screen.queryByText("Remind Hapag Kitchen to send their Catering quote")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Done for you today/ }));
    expect(screen.getByText("Remind Hapag Kitchen to send their Catering quote")).toBeTruthy();
  });
});
