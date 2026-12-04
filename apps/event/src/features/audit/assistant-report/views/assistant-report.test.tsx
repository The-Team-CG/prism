/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { PrismAiScorecard } from "@prism/types";
import { AssistantReportView } from "./assistant-report";

const report: PrismAiScorecard = {
  month: "2026-12",
  category: null,
  suggestions: { total: 59, saidYes: 48, notNow: 6, ranOutOfTime: 5, waiting: 0, untickedSteps: 4, failedSteps: 1 },
  doneForYou: 212,
  notNowReasons: [{ reason: "already_handled", count: 3 }, { reason: "wrong_supplier", count: 2 }, { reason: "no_reason", count: 1 }],
  eventDay: { noticed: 9, saidYes: 7, medianMinutesToYes: 3, medianMinutesToClosed: 28, closedAfterArrival: 5, sentToPmcm: 2, nobodyAnswered: 2 },
  urgentProblems: { handled: 19, onTime: 17, late: 2 },
  onTimeTargets: [
    { stage: "inquiry_reply", label: "Inquiries answered", hours: 24, met: 11, missed: 1 },
    { stage: "floor_plan_reply", label: "Client layouts answered", hours: 48, met: 0, missed: 0 },
    { stage: "supplier_quote", label: "Supplier quotes received", hours: 48, met: 30, missed: 4 },
  ],
  aiUse: { runs: 40, inputTokens: 90_000, outputTokens: 10_000 },
  followUps: { quoteReminders: { checked: 8, worked: 6 }, stillReviewing: { checked: 0, worked: 0 } },
};

describe("AssistantReportView", () => {
  it("shows counts anyone can check, in plain words", () => {
    render(<AssistantReportView report={report} />);

    expect(screen.getByText("Suggestions you said yes to").parentElement?.parentElement?.textContent).toContain("48 of 59");
    expect(screen.getByText("212")).toBeTruthy();
    expect(screen.getByText("28 min")).toBeTruthy();
    expect(screen.getByRole("list", { name: "The event-day loop" }).textContent).toContain("2 nobody answered, sent to PMCM");
    expect(screen.getByText("5 of 9 closed without PMCM stepping in")).toBeTruthy();
    expect(screen.getByText("Already handled").parentElement?.textContent).toContain("3");
    expect(screen.getByRole("img", { name: "Urgent problems handled within the target: 17 of 19" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Inquiries answered within 24 hours: 11 of 12" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Supplier quotes received within 48 hours: 30 of 34" })).toBeTruthy();
    expect(screen.queryByText(/Client layouts answered/)).toBeNull();
    expect(screen.getByRole("progressbar", { name: "Reminded suppliers quoted by the due time: 6 of 8" })).toBeTruthy();
    expect(screen.queryByText(/PMCM replied by the time/)).toBeNull();
    expect(screen.getByText("Model runs").parentElement?.textContent).toContain("40");
    expect(screen.getByText("Tokens").parentElement?.textContent).toContain("100,000");
  });

  it("says so plainly when nothing was closed on the event day yet", () => {
    render(<AssistantReportView report={{ ...report, eventDay: { ...report.eventDay, medianMinutesToClosed: null, medianMinutesToYes: null }, notNowReasons: [] }} />);

    expect(screen.getByText("No closed event-day problems yet")).toBeTruthy();
    expect(screen.getAllByText("Nothing yet this month.")).toHaveLength(1);
    cleanup();
    render(<AssistantReportView report={{ ...report, eventDay: { ...report.eventDay, medianMinutesToClosed: null } }} />);
    expect(screen.getByText("None closed yet; a yes came after 3 min")).toBeTruthy();
  });
});
