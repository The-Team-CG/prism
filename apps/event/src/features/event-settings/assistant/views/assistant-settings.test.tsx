/** @vitest-environment jsdom */
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PortalQueryProvider } from "@prism/portal-query";
import type { PrismAiAutonomy } from "@prism/types";
import { AssistantSettings } from "./assistant-settings";

const state = vi.hoisted(() => ({
  settings: null as PrismAiAutonomy | null,
  update: vi.fn(),
}));

vi.mock("../data/assistant-settings-repository", () => ({
  assistantSettings: { name: "test.assistant", staleMs: 0, fetch: async () => state.settings },
  updateAssistantSettings: state.update,
}));

const wrapper = ({ children }: { children: ReactNode }) => createElement(PortalQueryProvider, { actorKey: "maxine@pmcm.test", children });

describe("AssistantSettings", () => {
  it("groups jobs in plain words and saves each switch through the settings route", async () => {
    state.settings = {
      standardChanges: false,
      pausedEventIds: [],
      jobs: [
        { kind: "remind_supplier_to_quote", description: "Reminds a supplier who hasn't sent their quote, using PMCM's template", changeType: "standard", ownerRole: "pmcm-admin", dailyCap: 30, doneOnItsOwn: 30, askFirst: false },
        { kind: "request_supplier_quote", description: "Finds a replacement supplier and asks them to quote", changeType: "normal", ownerRole: "pmcm-admin", dailyCap: 10, doneOnItsOwn: null, askFirst: true },
        { kind: "log_urgent_issue", description: "Logs an urgent problem on the event day", changeType: "emergency", ownerRole: "coordinator", dailyCap: 20, doneOnItsOwn: null, askFirst: true },
      ],
    };
    state.update.mockResolvedValue(state.settings);
    render(<AssistantSettings event={{ id: "evt_1", eventName: "Tan Corporate Gala" }} />, { wrapper });

    expect(await screen.findByText("30 of 30 in the last 24 hours, so the rest ask first")).toBeTruthy();
    expect(screen.getByText("Coordinator at the event")).toBeTruthy();
    expect(screen.getByText("Signing the conforme")).toBeTruthy();

    fireEvent.click(screen.getByRole("switch", { name: "Small jobs on its own" }));
    await waitFor(() => expect(state.update).toHaveBeenCalledWith({ standardChanges: true }));
    fireEvent.click(screen.getByRole("switch", { name: /Ask me first: Reminds a supplier/ }));
    await waitFor(() => expect(state.update).toHaveBeenCalledWith({ askFirst: { kind: "remind_supplier_to_quote", value: true } }));
    fireEvent.click(screen.getByRole("switch", { name: "Pause P.R.I.S.M for Tan Corporate Gala" }));
    await waitFor(() => expect(state.update).toHaveBeenCalledWith({ pausedEvent: { eventId: "evt_1", paused: true } }));
  });
});
