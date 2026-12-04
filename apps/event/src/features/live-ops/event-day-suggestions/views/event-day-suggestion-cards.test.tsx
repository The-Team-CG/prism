/** @vitest-environment jsdom */
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import type { PrismAiEventSuggestion } from "@prism/types";
import { EventDaySuggestionCards } from "./event-day-suggestion-cards";

const feed = vi.hoisted(() => ({ items: [] as PrismAiEventSuggestion[] }));
const decisions = vi.hoisted(() => ({ coordinator: { approve: vi.fn(), decline: vi.fn(), retryStep: vi.fn() }, pmcm: { approve: vi.fn(), decline: vi.fn(), retryStep: vi.fn() } }));

vi.mock("../data/event-day-suggestions-repository", () => ({
  eventDaySuggestions: { name: "test.event-day-suggestions", staleMs: 0, fetch: async () => ({ items: feed.items }) },
}));
vi.mock("@/features/command-inbox/decide-suggestion/data/suggestion-decision-repository", () => ({
  suggestionDecisionRepository: decisions.pmcm,
  coordinatorSuggestionDecisionRepository: decisions.coordinator,
}));

const wrapper = ({ children }: { children: ReactNode }) => createElement(PortalQueryProvider, { actorKey: "joy@pmcm.test", children });

const base: PrismAiEventSuggestion = {
  id: "sug_1", label: "LumaPro hasn't arrived", why: "LumaPro (Lights and Sound) was due at 1:00 PM and hasn't checked in.",
  status: "pending", createdAt: "2026-12-05T05:40:00.000Z", decideBy: "2026-12-05T05:55:00.000Z", decidedBy: null, decidedAt: null,
  checkBackAt: null, outcome: null, checkedAt: null,
  steps: [{ step: 0, label: "Log an urgent problem: LumaPro hasn't arrived" }, { step: 1, label: "Add a task to call LumaPro now" }],
  runs: [],
  supplier: null,
};

describe("EventDaySuggestionCards", () => {
  it("lets the coordinator say yes in one tap, as themselves", async () => {
    feed.items = [base];
    decisions.coordinator.approve.mockResolvedValueOnce({ id: "sug_1", status: "approved", runs: [] });
    render(<EventDaySuggestionCards eventId="evt_1" audience="coordinator" />, { wrapper });

    expect(await screen.findByText(/was due at 1:00 PM and hasn't checked in/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Yes, do it" }));

    await waitFor(() => expect(decisions.coordinator.approve).toHaveBeenCalledWith("sug_1", []));
    expect(decisions.pmcm.approve).not.toHaveBeenCalled();
  });

  it("shows how late the supplier is, the minutes left to decide, and a one-tap call to their contact", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-05T05:51:00.000Z"));
    feed.items = [{ ...base, supplier: { name: "LumaPro", category: "Lights and Sound", dueAt: "2026-12-05T05:00:00.000Z", contactName: "Rosa Mendoza", phone: "+63 917 555 0142" } }];
    render(<EventDaySuggestionCards eventId="evt_1" audience="coordinator" />, { wrapper });

    expect(await screen.findByText("51 min late")).toBeTruthy();
    expect(screen.getByRole("img", { name: "4 minutes left to decide" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Call" }).getAttribute("href")).toBe("tel:+639175550142");
    expect(screen.getByText("Rosa Mendoza")).toBeTruthy();
    vi.setSystemTime(new Date("2026-12-05T07:42:00.000Z"));
    feed.items = [{ ...feed.items[0], id: "sug_hours" }];
    render(<EventDaySuggestionCards eventId="evt_2" audience="coordinator" />, { wrapper });
    expect(await screen.findByText("2 h 42 min late")).toBeTruthy();
    vi.useRealTimers();
  });

  it("puts a suggestion off from the Not now menu, without the PMCM-only wrong-supplier reason", async () => {
    feed.items = [base];
    decisions.coordinator.decline.mockResolvedValueOnce({ id: "sug_1", status: "rejected", runs: [] });
    render(<EventDaySuggestionCards eventId="evt_1" audience="coordinator" />, { wrapper });

    fireEvent.pointerDown(await screen.findByRole("button", { name: "Not now" }), { button: 0, ctrlKey: false });
    expect((await screen.findAllByRole("menuitem")).map((item) => item.textContent)).toEqual(["Already handled", "Not needed", "Other reason"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Already handled" }));

    await waitFor(() => expect(decisions.coordinator.decline).toHaveBeenCalledWith("sug_1", "already_handled"));
  });

  it("tells the short story once it is done", async () => {
    feed.items = [{
      ...base, status: "approved", decidedBy: "Joy", decidedAt: "2026-12-05T05:43:00.000Z", checkBackAt: "2026-12-05T05:58:00.000Z",
      outcome: "arrived", checkedAt: "2026-12-05T06:10:00.000Z",
      runs: [
        { step: 0, kind: "log_urgent_issue", label: "Log an urgent problem: LumaPro hasn't arrived", status: "done", error: null, finishedAt: "2026-12-05T05:43:00.000Z" },
        { step: 1, kind: "ask_to_call_supplier", label: "Add a task to call LumaPro now", status: "done", error: null, finishedAt: "2026-12-05T05:43:00.000Z" },
      ],
    }];
    render(<EventDaySuggestionCards eventId="evt_1" audience="coordinator" />, { wrapper });

    expect(await screen.findByText("Joy said yes")).toBeTruthy();
    expect(screen.getByText("Add a task to call LumaPro now")).toBeTruthy();
    expect(screen.getByText("Checked in, so P.R.I.S.M closed the problem")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Yes, do it" })).toBeNull();
  });
});
