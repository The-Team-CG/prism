import type { PrismAiEventSuggestion } from "@prism/types";

export type TimelineTone = "prism" | "person" | "done" | "warning";
export type TimelineEntry = { at: string | null; text: string; tone: TimelineTone };

const OUTCOME_TEXT: Record<NonNullable<PrismAiEventSuggestion["outcome"]>, { text: string; tone: TimelineTone }> = {
  arrived: { text: "Checked in, so P.R.I.S.M closed the problem", tone: "done" },
  escalated: { text: "Still not here, so P.R.I.S.M sent it to PMCM", tone: "warning" },
  escalated_unanswered: { text: "Nobody answered in time, so P.R.I.S.M sent it to PMCM", tone: "warning" },
};

export function eventDayTimeline(suggestion: PrismAiEventSuggestion): TimelineEntry[] {
  const entries: TimelineEntry[] = [{ at: suggestion.createdAt, text: "P.R.I.S.M noticed", tone: "prism" }];
  if (suggestion.status === "approved" || suggestion.status === "rejected") {
    entries.push({ at: suggestion.decidedAt, text: `${suggestion.decidedBy ?? "Someone"} said ${suggestion.status === "approved" ? "yes" : "not now"}`, tone: "person" });
  }
  for (const run of suggestion.runs) {
    if (run.status === "done") entries.push({ at: run.finishedAt, text: run.label, tone: "person" });
    if (run.status === "failed") entries.push({ at: run.finishedAt, text: `${run.label} didn't go through`, tone: "warning" });
  }
  if (suggestion.outcome) entries.push({ at: suggestion.checkedAt, ...OUTCOME_TEXT[suggestion.outcome] });
  else if (suggestion.status === "approved" && suggestion.checkBackAt) entries.push({ at: suggestion.checkBackAt, text: "P.R.I.S.M checks again", tone: "prism" });
  return entries;
}

export function isSettled(suggestion: PrismAiEventSuggestion): boolean {
  return suggestion.status === "rejected" || suggestion.outcome !== null;
}
