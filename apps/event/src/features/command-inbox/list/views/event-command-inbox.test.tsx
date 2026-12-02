/** @vitest-environment jsdom */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { PrismPmcmCommandInbox } from "@prism/types";
import { EventCommandInbox } from "./event-command-inbox";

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
    expect(screen.getByText("Loading command inbox...")).toBeTruthy();
    expect(screen.queryByText("No pending actions")).toBeNull();
    expect(screen.queryByText("Could not load inbox")).toBeNull();
  });

  it("shows the error panel when load has failed", () => {
    render(<EventCommandInbox inbox={null} onRefresh={() => {}} onPageChange={() => {}} loadFailed={true} />);
    expect(screen.getByText("Could not load inbox")).toBeTruthy();
    expect(screen.queryByText("Loading command inbox...")).toBeNull();
  });

  it("shows the true empty-state panel once inbox has loaded with no items", () => {
    render(<EventCommandInbox inbox={EMPTY_INBOX} onRefresh={() => {}} onPageChange={() => {}} loadFailed={false} />);
    expect(screen.getByText("No pending actions")).toBeTruthy();
    expect(screen.queryByText("Loading command inbox...")).toBeNull();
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
    // No "Blocker" pill: the red tile and the lateness say it.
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
    // Each item stays reachable inside the group.
    expect(within(cluster).getAllByTestId("command-inbox-row")).toHaveLength(3);
  });
});
