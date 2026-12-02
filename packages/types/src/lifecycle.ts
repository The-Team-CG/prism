import { calendarDayNumber } from "./coordinator-focus.js";
export const PRISM_LIFECYCLE_STAGES = [
  "inquiry",
  "briefing_proposal",
  "conforme",
  "planning",
  "event_day",
  "closure_archive",
] as const;

export type PrismLifecycleStage = (typeof PRISM_LIFECYCLE_STAGES)[number];

export const PRISM_LIFECYCLE_TRANSITIONS: Record<PrismLifecycleStage, PrismLifecycleStage[]> = {
  inquiry: ["briefing_proposal"],
  briefing_proposal: ["conforme"],
  conforme: ["planning"],
  planning: ["event_day"],
  event_day: ["closure_archive"],
  closure_archive: [],
};

export function nextPrismLifecycleStages(stage: PrismLifecycleStage): PrismLifecycleStage[] {
  return PRISM_LIFECYCLE_TRANSITIONS[stage];
}

export const PRISM_LIFECYCLE_STAGE_LABELS: Record<PrismLifecycleStage, string> = {
  inquiry: "Inquiry",
  briefing_proposal: "Briefing & proposal",
  conforme: "Conforme",
  planning: "Pre-planning",
  event_day: "Onsite",
  closure_archive: "Post-event",
};

export interface PrismLifecycleStageFacts {
  status: string;
  archived?: boolean;
  actualEndedAt?: string | Date | null;
  clientPortalStatus?: string;
  proposalClientStatus?: string | null;
}

export const PRISM_CLIENT_PORTAL_STATUSES = ["locked", "limited", "unlocked"] as const;
export type PrismClientPortalStatus = (typeof PRISM_CLIENT_PORTAL_STATUSES)[number];

export function isClientPortalOpen(status?: string | null): boolean {
  return status === "limited" || status === "unlocked";
}

export function derivePrismLifecycleStage(event: PrismLifecycleStageFacts): PrismLifecycleStage {
  if (event.archived || event.actualEndedAt || /^(completed|closed|archived)$/.test(event.status)) return "closure_archive";
  if (event.status === "event_day") return "event_day";
  const proposalApproved = event.proposalClientStatus === "approved";
  if (event.clientPortalStatus === "unlocked") return proposalApproved ? "planning" : "briefing_proposal";
  if (event.clientPortalStatus === "limited") return proposalApproved ? "conforme" : "briefing_proposal";
  return "inquiry";
}

export function isPrismEventDateConfirmed(event: Pick<PrismLifecycleStageFacts, "status">): boolean {
  return event.status !== "date_to_be_confirmed";
}

export function isPrismCloseOutOwed(event: PrismLifecycleStageFacts & { eventDate: string }, todayKey: string): boolean {
  const stage = derivePrismLifecycleStage(event);
  if (stage === "event_day" || stage === "closure_archive") return false;
  return calendarDayNumber(todayKey) - calendarDayNumber(event.eventDate) > 0;
}

export function isBeforePrismEventDay(stage: PrismLifecycleStage): boolean {
  return PRISM_LIFECYCLE_STAGES.indexOf(stage) < PRISM_LIFECYCLE_STAGES.indexOf("event_day");
}

export type PrismInquiryGateStatus =
  | "new"
  | "pending_review"
  | "accepted"
  | "declined"
  | "cancelled";

export type PrismConformeStatus = "not_required" | "pending" | "sent" | "signed" | "expired";

export interface PrismPortalGateInput {
  inquiryStatus: PrismInquiryGateStatus;
  conformeStatus: PrismConformeStatus;
}

export function canClientAccessPortal(input: PrismPortalGateInput): boolean {
  return input.inquiryStatus === "accepted" && input.conformeStatus === "signed";
}

export function canCreateEventWorkspace(input: PrismPortalGateInput): boolean {
  return canClientAccessPortal(input);
}
