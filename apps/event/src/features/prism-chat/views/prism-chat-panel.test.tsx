/** @vitest-environment jsdom */
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import type { PrismChatAnswer } from "@prism/types";
import { PrismChatPanel } from "./prism-chat-panel";

const chat = vi.hoisted(() => ({ pmcm: { ask: vi.fn() }, coordinator: { ask: vi.fn() } }));
const decisions = vi.hoisted(() => ({ pmcm: { approve: vi.fn(), decline: vi.fn(), retryStep: vi.fn() }, coordinator: { approve: vi.fn(), decline: vi.fn(), retryStep: vi.fn() } }));

vi.mock("../data/prism-chat-repository", () => ({ prismChatRepositories: chat }));
vi.mock("@/features/command-inbox/decide-suggestion/data/suggestion-decision-repository", () => ({
  suggestionDecisionRepository: decisions.pmcm,
  coordinatorSuggestionDecisionRepository: decisions.coordinator,
}));
vi.mock("@/features/live-ops/event-day-suggestions/data/event-day-suggestions-repository", () => ({
  eventDaySuggestions: { name: "test.event-day-suggestions", staleMs: 0, fetch: async () => ({ items: [] }) },
}));

const wrapper = ({ children }: { children: ReactNode }) => createElement(PortalQueryProvider, { actorKey: "ben@pmcm.test", children });

const lateLights: PrismChatAnswer = {
  mode: "onsite",
  questionsLeft: 29,
  blocks: [
    { kind: "text", text: "One supplier isn't here yet." },
    { kind: "records", title: "Not here yet", pack: "suppliers", rows: [{ id: "req_lights", title: "Bright Lights Co.", detail: "Lights · late, not here yet, due 2:00 PM", flagged: true }] },
    { kind: "progress", label: "Guests checked in", done: 80, total: 200, unit: "count" },
    { kind: "action", suggestion: {
      id: "aisug_1", label: "Bright Lights Co. hasn't arrived", why: "Bright Lights Co. (Lights) was due at 2:00 PM and hasn't checked in.", decideBy: "2026-12-05T07:45:00.000Z", pending: true,
      steps: [{ step: 0, label: "Log an urgent problem: Bright Lights Co. hasn't arrived" }, { step: 1, label: "Add a task to call Bright Lights Co. now" }],
    } },
    { kind: "choices", options: ["What's overdue right now?"] },
  ],
};

describe("PrismChatPanel", () => {
  it("answers in plain blocks, asks before acting, and carries the conversation into a follow-up", async () => {
    chat.coordinator.ask.mockResolvedValueOnce(lateLights).mockResolvedValueOnce({ mode: "onsite", questionsLeft: 28, blocks: [{ kind: "limit", text: "P.R.I.S.M can't answer right now. Try again in a few minutes." }] });
    decisions.coordinator.approve.mockResolvedValueOnce({ id: "aisug_1", status: "approved", runs: [] });
    render(<PrismChatPanel eventId="evt_1" audience="coordinator" moment="onsite" />, { wrapper });

    fireEvent.click(screen.getByRole("button", { name: "Who isn't here yet?" }));

    expect(await screen.findByText("Bright Lights Co.")).toBeTruthy();
    expect(screen.getByText(/needs attention/)).toBeTruthy();
    expect(screen.getByRole("progressbar", { name: "Guests checked in" }).getAttribute("aria-valuenow")).toBe("40");
    expect(chat.coordinator.ask).toHaveBeenCalledWith("evt_1", { question: "Who isn't here yet?", history: [] });
    expect(chat.pmcm.ask).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox", { name: "Add a task to call Bright Lights Co. now" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, do it" }));
    await waitFor(() => expect(decisions.coordinator.approve).toHaveBeenCalledWith("aisug_1", [1]));
    expect(await screen.findByText(/P.R.I.S.M did it with your OK/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "What's overdue right now?" }));
    expect(await screen.findByText(/can't answer right now/)).toBeTruthy();
    const [, followUp] = chat.coordinator.ask.mock.calls[1];
    expect(followUp.history).toEqual([{ question: "Who isn't here yet?", answer: expect.stringContaining("Not here yet: Bright Lights Co.") }]);
  });
});
