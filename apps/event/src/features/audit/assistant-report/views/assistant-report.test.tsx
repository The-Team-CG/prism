/** @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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
};

describe("AssistantReportView", () => {
  it("shows counts anyone can check, in plain words", () => {
    render(<AssistantReportView report={report} />);

    expect(screen.getByText("Suggestions you said yes to").parentElement?.textContent).toContain("48 of 59");
    expect(screen.getByText("212")).toBeTruthy();
    expect(screen.getByText("28 min")).toBeTruthy();
    expect(screen.getByText("Already handled").parentElement?.textContent).toContain("3");
    expect(screen.getByText("Handled within the target").parentElement?.textContent).toContain("17 of 19");
    expect(screen.getByText("Inquiries answered within 24 hours").parentElement?.textContent).toContain("11 of 12");
    expect(screen.getByText("Supplier quotes received within 48 hours").parentElement?.textContent).toContain("30 of 34");
    expect(screen.queryByText(/Client layouts answered/)).toBeNull();
    expect(screen.getByText(/AI use this month: 40 model runs, 100,000 tokens/)).toBeTruthy();
  });

  it("says so plainly when nothing was closed on the event day yet", () => {
    render(<AssistantReportView report={{ ...report, eventDay: { ...report.eventDay, medianMinutesToClosed: null, medianMinutesToYes: null }, notNowReasons: [] }} />);

    expect(screen.getByText("No closed event-day problems yet")).toBeTruthy();
    expect(screen.getAllByText("Nothing yet this month.")).toHaveLength(1);
  });
});
