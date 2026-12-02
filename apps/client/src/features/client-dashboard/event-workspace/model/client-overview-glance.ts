import { PRISM_LIFECYCLE_STAGES, PRISM_LIFECYCLE_STAGE_LABELS, derivePrismLifecycleStage, type PrismClientOcularVisit, type PrismEvent, type PrismLifecycleStage, type PrismPaymentMilestone } from "@prism/types";

export type JourneyStepId = "request" | "briefing" | "proposal" | "conforme" | "planning" | "event" | "after";
export type JourneyStep = { id: JourneyStepId; label: string; state: "done" | "current" | "next"; note?: string; progress?: number };

const JOURNEY: Array<{ id: JourneyStepId; label: string }> = [
  { id: "request", label: "Request" },
  { id: "briefing", label: "Briefing" },
  { id: "proposal", label: "Proposal" },
  { id: "conforme", label: "Conforme" },
  { id: "planning", label: "Planning" },
  { id: "event", label: "Event day" },
  { id: "after", label: "After" },
];

export function journeyPosition(stage: PrismLifecycleStage, hasBriefing: boolean): JourneyStepId {
  if (stage === "inquiry") return "request";
  if (stage === "briefing_proposal") return hasBriefing ? "proposal" : "briefing";
  if (stage === "conforme") return "conforme";
  if (stage === "planning") return "planning";
  if (stage === "event_day") return "event";
  return "after";
}

const shortDay = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00+08:00` : value).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "Asia/Manila" });

type JourneyState = JourneyStep["state"];

function journeyState(index: number, current: number): JourneyState {
  if (index < current) return "done";
  return index === current ? "current" : "next";
}

function journeyNote(id: JourneyStepId, state: JourneyState, facts: { done: Partial<Record<JourneyStepId, string | undefined>>; leftForYou: number; eventDate: string }): string | undefined {
  if (state === "done") return facts.done[id];
  if (state === "current") return facts.leftForYou ? `${facts.leftForYou} left for you` : "Nothing waiting on you";
  if (id === "event") return shortDay(facts.eventDate);
  return id === "after" ? "Feedback" : undefined;
}

function currentProgress(id: JourneyStepId, planning: { done: number; total: number } | undefined, proposalWaiting: boolean): number | undefined {
  if (id === "planning" && planning?.total) return planning.done / planning.total;
  return id === "proposal" && proposalWaiting ? 0.5 : undefined;
}

export function clientJourney({ event, hasBriefing, briefingAt, proposalAt, conformeAt, leftForYou, proposalWaiting = false, planning }: {
  event: Parameters<typeof derivePrismLifecycleStage>[0] & Pick<PrismEvent, "eventDate">;
  hasBriefing: boolean;
  briefingAt?: string | null;
  proposalAt: string | null;
  conformeAt: string | null;
  leftForYou: number;
  proposalWaiting?: boolean;
  planning?: { done: number; total: number };
}): JourneyStep[] {
  const current = JOURNEY.findIndex((step) => step.id === journeyPosition(derivePrismLifecycleStage(event), hasBriefing));
  const done: Partial<Record<JourneyStepId, string | undefined>> = {
    briefing: briefingAt ? shortDay(briefingAt) : undefined,
    proposal: proposalAt ? `Approved ${shortDay(proposalAt)}` : undefined,
    conforme: conformeAt ? `Signed ${shortDay(conformeAt)}` : undefined,
  };
  return JOURNEY.map((step, index) => {
    const state = journeyState(index, current);
    const note = journeyNote(step.id, state, { done, leftForYou, eventDate: event.eventDate });
    const progress = state === "current" ? currentProgress(step.id, planning, proposalWaiting) : undefined;
    return { ...step, state, note, ...(progress !== undefined ? { progress } : {}) };
  });
}

export type SinceLastVisitItem = { id: "messages" | "files" | "notices"; text: string };

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

export function sinceLastVisitItems({ unreadMessages, newFiles, unreadNotices }: { unreadMessages?: number; newFiles?: number; unreadNotices?: number }): SinceLastVisitItem[] {
  const items: SinceLastVisitItem[] = [];
  if (unreadMessages) items.push({ id: "messages", text: count(unreadMessages, "new message", "new messages") });
  if (newFiles) items.push({ id: "files", text: count(newFiles, "new file", "new files") });
  if (unreadNotices) items.push({ id: "notices", text: count(unreadNotices, "unread notice", "unread notices") });
  return items;
}

export function ocularVisitLine(visit: PrismClientOcularVisit | null): { label: string; at: string | null; note?: string } | null {
  if (visit?.status === "scheduled") return { label: "Venue visit", at: visit.scheduledAt, ...(visit.scheduleNote?.trim() ? { note: visit.scheduleNote.trim() } : {}) };
  if (visit?.status === "requested") return { label: "Venue visit requested · PMCM will set the date", at: null };
  return null;
}

export function stageReachedMessage(previous: string | null, current: PrismLifecycleStage): string | null {
  if (!previous) return null;
  const before = PRISM_LIFECYCLE_STAGES.indexOf(previous as PrismLifecycleStage);
  if (before < 0 || PRISM_LIFECYCLE_STAGES.indexOf(current) <= before) return null;
  return `Your event moved to ${PRISM_LIFECYCLE_STAGE_LABELS[current]}`;
}

export function paymentTotals(payments: Pick<PrismPaymentMilestone, "amount" | "amountPaid" | "supersededAt">[]): { billed: number; paid: number } {
  const live = payments.filter((payment) => !payment.supersededAt);
  return {
    billed: live.reduce((sum, payment) => sum + payment.amount, 0),
    paid: live.reduce((sum, payment) => sum + Math.min(payment.amountPaid, payment.amount), 0),
  };
}
