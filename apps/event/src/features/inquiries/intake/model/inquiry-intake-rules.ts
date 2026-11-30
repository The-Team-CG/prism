import {
  INQUIRY_CLIENT_CATEGORIES,
  logInquiryOnBehalfSchema,
  parseContract,
  type LogInquiryOnBehalfInput,
  type PrismInquiry,
  type PrismInquiryMergeRecord,
} from "@prism/types";

export type { LogInquiryOnBehalfInput };

/**
 * UAT 3.6: the open inquiry this one repeats, when it still holds the date. Such a repeat cannot be accepted into a
 * second event; the API refuses it as well.
 */
export function repeatInquiryHoldingDate(inquiry: Pick<PrismInquiry, "duplicateOfInquiryId" | "status">, allInquiries: PrismInquiry[]): PrismInquiry | null {
  if (!inquiry.duplicateOfInquiryId || inquiry.status === "accepted" || inquiry.status === "declined") return null;
  const original = allInquiries.find((candidate) => candidate.id === inquiry.duplicateOfInquiryId);
  return original && original.status !== "declined" ? original : null;
}

export const declineReasons = ["Date Unavailable", "Outside Service Scope", "Budget Too Low", "Prior Issue", "Other"];
export const logFormEventTypes = [
  "Corporate event",
  "Conference",
  "Gala",
  "Product launch",
  "Private celebration",
  "Training or workshop",
  "Other",
];
export const logFormClientTypes: readonly string[] = INQUIRY_CLIENT_CATEGORIES;
export const logFormChannels = ["Walk-In", "Phone"];
export const logFormReferralSources = [
  "P.R.I.S.M Website",
  "PMCM Facebook",
  "BNI Referral",
  "Colleague or Friend",
  "Attended a PMCM Event",
  "Other",
];

// Channel and referral source start unset: a default would record a guess about how the client reached PMCM.
export const initialLogForm = {
  clientName: "",
  companyName: "",
  email: "",
  eventName: "",
  eventType: "",
  eventDate: "",
  clientType: "",
  source: "",
  channel: "",
  referralDetails: "",
  message: "",
};

export type InquiryLogForm = typeof initialLogForm;

export function matchesAllOrValue(selected: string, value?: string | null) {
  return selected === "all" || selected === value;
}

/** Status filter value for the inquiries PMCM still has to decide on. */
export const AWAITING_REVIEW = "awaiting_review";

function matchesStatusFilter(selected: string, status: string) {
  return selected === AWAITING_REVIEW ? status === "new" : matchesAllOrValue(selected, status);
}

/** Undecided inquiries first, then newest received. */
export function compareIntakeInquiries(
  left: Pick<PrismInquiry, "status" | "createdAt">,
  right: Pick<PrismInquiry, "status" | "createdAt">,
) {
  const awaiting = Number(right.status === "new") - Number(left.status === "new");
  return awaiting || new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
}

export function dateRangeMatches(value: string, range: string, now = new Date()) {
  if (range === "all") return true;
  const date = new Date(value);
  const days = Math.floor((date.getTime() - now.getTime()) / 86_400_000);
  if (range === "next_30") return days >= 0 && days <= 30;
  if (range === "next_90") return days >= 0 && days <= 90;
  if (range === "past_30") return days < 0 && days >= -30;
  return true;
}

export function inquiryMatchesIntakeFilters(
  inquiry: Pick<
    PrismInquiry,
    "clientName" | "companyName" | "email" | "eventName" | "status" | "source" | "clientType" | "eventDate"
  >,
  filters: { query: string; status: string; source: string; clientType: string; dateRange: string },
  now = new Date(),
) {
  const haystack = `${inquiry.clientName} ${inquiry.companyName ?? ""} ${inquiry.email} ${inquiry.eventName}`.toLowerCase();
  const query = filters.query.trim().toLowerCase();
  if (query && !haystack.includes(query)) return false;
  if (!matchesStatusFilter(filters.status, inquiry.status)) return false;
  if (!matchesAllOrValue(filters.source, inquiry.source)) return false;
  if (!matchesAllOrValue(filters.clientType, inquiry.clientType)) return false;
  return dateRangeMatches(inquiry.eventDate, filters.dateRange, now);
}

/** How long a new inquiry has waited for PMCM's decision, coloured once it is worth chasing (2 days) or late (5). */
export function inquiryWaitingAge(inquiry: Pick<PrismInquiry, "status" | "createdAt">, now = new Date()): { label: string; tone: "late" | "stale" | "fresh" } | null {
  if (inquiry.status !== "new") return null;
  const received = new Date(inquiry.createdAt).getTime();
  if (!Number.isFinite(received)) return null;
  const days = Math.max(0, Math.floor((now.getTime() - received) / 86_400_000));
  const label = days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`;
  return { label, tone: days >= 5 ? "late" : days >= 2 ? "stale" : "fresh" };
}

/** The client's other inquiries (same email, or same company), for "returning client" on review. Null for a first inquiry. */
export function clientInquiryHistory(
  inquiry: Pick<PrismInquiry, "id" | "email" | "companyName">,
  allInquiries: Array<Pick<PrismInquiry, "id" | "email" | "companyName" | "status" | "acceptedAt" | "eventName" | "eventDate">>,
): { earlier: number; accepted: number; lastEventName?: string } | null {
  const email = inquiry.email?.trim().toLowerCase();
  const company = inquiry.companyName?.trim().toLowerCase();
  const others = allInquiries.filter((other) => other.id !== inquiry.id
    && ((email && other.email?.trim().toLowerCase() === email) || (company && other.companyName?.trim().toLowerCase() === company)));
  if (others.length === 0) return null;
  const accepted = others.filter((other) => other.status === "accepted" || Boolean(other.acceptedAt));
  const last = [...accepted].sort((a, b) => (b.eventDate ?? "").localeCompare(a.eventDate ?? ""))[0];
  return { earlier: others.length, accepted: accepted.length, lastEventName: last?.eventName };
}

export type InquiryFunnel = { toReview: number; waitingForConforme: number; signedThisMonth: number };

/** The inquiry funnel's counts: new to decide, accepted but not yet signed, and conformes signed this month. */
export function inquiryFunnel(
  inquiries: Array<Pick<PrismInquiry, "status" | "acceptedAt" | "conformeSignedAt">>,
  now = new Date(),
): InquiryFunnel {
  const month = now.toISOString().slice(0, 7);
  let toReview = 0;
  let waitingForConforme = 0;
  let signedThisMonth = 0;
  for (const inquiry of inquiries) {
    if (inquiry.status === "new") toReview += 1;
    const accepted = inquiry.status === "accepted" || Boolean(inquiry.acceptedAt);
    if (accepted && !inquiry.conformeSignedAt) waitingForConforme += 1;
    if (inquiry.conformeSignedAt?.slice(0, 7) === month) signedThisMonth += 1;
  }
  return { toReview, waitingForConforme, signedThisMonth };
}

/**
 * Labels of the basic fields still empty, in form order. Empty means Save is enabled. The rest may be left blank:
 * the inquiry is then saved as Pending Full Details until it is completed.
 */
export function inquiryLogMissingFields(form: InquiryLogForm): string[] {
  const missing: Array<[string, boolean]> = [
    ["Client name", !form.clientName.trim()],
    ["Email", !form.email.trim()],
    ["Event name", !form.eventName.trim()],
    ["Event date", !form.eventDate],
  ];
  return missing.filter(([, isMissing]) => isMissing).map(([name]) => name);
}

export function isInquiryLogFormReady(form: InquiryLogForm) {
  return inquiryLogMissingFields(form).length === 0;
}

export function inquiryExtraDetailFields(inquiry: PrismInquiry) {
  const candidates: Array<[string, string | null | undefined]> = [
    ["Referral", inquiry.referralDetails],
    ["Channel", inquiry.channel],
    ["Seating", inquiry.seatingArrangement],
    ["Stage", inquiry.stagePosition],
    ["Setup notes", inquiry.setupNotes],
    ["Logged by", inquiry.loggedByName],
    ["Duplicate of", inquiry.duplicateOfInquiryId],
    ["Previously declined", inquiry.previouslyDeclined ? "Yes" : null],
    ["Previous decline", inquiry.previousDeclineReason],
    ["Decline reason", inquiry.declineReason],
  ];
  return candidates.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

/** An inquiry can be merged as a source unless it is already merged or has been accepted into a conforme path. */
export function canMergeInquiry(inquiry: Pick<PrismInquiry, "status" | "mergedIntoInquiryId">) {
  return !inquiry.mergedIntoInquiryId && inquiry.status !== "accepted";
}

/** Primary candidates: open inquiries sharing the organization key or the contact email. The API enforces the same rule. */
export function inquiryMergeCandidates(inquiry: PrismInquiry, all: PrismInquiry[]) {
  if (!canMergeInquiry(inquiry)) return [];
  const email = inquiry.email.trim().toLowerCase();
  return all.filter(
    (other) =>
      other.id !== inquiry.id &&
      !other.mergedIntoInquiryId &&
      ((Boolean(inquiry.organizationKey) && other.organizationKey === inquiry.organizationKey) ||
        other.email.trim().toLowerCase() === email),
  );
}

function cueInquiryLabel(item: PrismInquiry | undefined, fallbackId: string) {
  return item ? `${item.clientName} (${item.eventName})` : fallbackId;
}

function mergedIntoCue(inquiry: PrismInquiry, byId: Map<string, PrismInquiry>) {
  if (!inquiry.mergedIntoInquiryId) return null;
  return `Merged into ${cueInquiryLabel(byId.get(inquiry.mergedIntoInquiryId), inquiry.mergedIntoInquiryId)}`;
}

function duplicateCue(inquiry: PrismInquiry, byId: Map<string, PrismInquiry>) {
  if (!inquiry.duplicateOfInquiryId) return null;
  return `Possible duplicate of ${cueInquiryLabel(byId.get(inquiry.duplicateOfInquiryId), inquiry.duplicateOfInquiryId)}`;
}

function declinedCue(inquiry: PrismInquiry) {
  if (!inquiry.previouslyDeclined) return null;
  return inquiry.previousDeclineReason ? `Previously declined: ${inquiry.previousDeclineReason}` : "Previously declined";
}

function parallelCue(count: number) {
  if (count <= 0) return null;
  return `${count} other open ${count === 1 ? "inquiry" : "inquiries"} for this organization`;
}

function highFitCue(inquiry: PrismInquiry) {
  return inquiry.highFit ? "High fit: corporate or government client with a named organization" : null;
}

function mergeHistoryCue(merge: PrismInquiryMergeRecord) {
  return `Merged ${merge.mergedInquiryName || "an inquiry"} in by ${merge.actorName} on ${merge.matchBasis} match: ${merge.reason}`;
}

/** Plain-text history cues for the inquiry drawer. Names come from the loaded inquiry list when available. */
export function inquiryHistoryCues(inquiry: PrismInquiry, all: PrismInquiry[]) {
  const byId = new Map(all.map((item) => [item.id, item]));
  const cues = [
    mergedIntoCue(inquiry, byId),
    duplicateCue(inquiry, byId),
    declinedCue(inquiry),
    parallelCue(inquiry.parallelInquiryIds?.length ?? 0),
    highFitCue(inquiry),
    ...(inquiry.mergeHistory ?? []).map(mergeHistoryCue),
  ];
  return cues.filter((cue): cue is string => cue !== null);
}

export function toLogInquiryInput(form: InquiryLogForm): LogInquiryOnBehalfInput {
  return parseContract(logInquiryOnBehalfSchema, {
    clientName: form.clientName.trim(),
    companyName: form.companyName.trim() || undefined,
    email: form.email.trim(),
    eventName: form.eventName.trim(),
    eventType: form.eventType || undefined,
    eventDate: form.eventDate,
    clientType: form.clientType || undefined,
    source: form.source || undefined,
    channel: form.channel || undefined,
    referralDetails: form.referralDetails.trim() || undefined,
    message: form.message.trim() || undefined,
  }, "Log inquiry on behalf");
}

export type InquiryNextStep = { label: string; tone: "action" | "waiting" | "done" };

/** What PMCM does next with an inquiry, from first review to the client's portal being in use. */
export function inquiryNextStep(
  inquiry: Pick<
    PrismInquiry,
    "status" | "conformeSentAt" | "conformeSignedAt" | "portalInvitationStatus" | "portalActivatedAt"
  >,
): InquiryNextStep {
  if (inquiry.status === "declined") return { label: "Declined", tone: "done" };
  if (inquiry.status !== "accepted") return { label: "Review inquiry", tone: "action" };
  // Briefing and proposal come first; PMCM sends the conforme once the client approves the proposal.
  if (!inquiry.conformeSentAt && !inquiry.conformeSignedAt) return { label: "Briefing & proposal in Events", tone: "waiting" };
  if (!inquiry.conformeSignedAt) return { label: "Waiting for signed conforme", tone: "waiting" };
  if (inquiry.portalActivatedAt) return { label: "Planning in Events", tone: "done" };
  if (inquiry.portalInvitationStatus === "expired") return { label: "Re-send client invitation", tone: "action" };
  if (inquiry.portalInvitationStatus === "sent" || inquiry.portalInvitationStatus === "opened") {
    return { label: "Waiting for client to activate", tone: "waiting" };
  }
  return { label: "Send client invitation", tone: "action" };
}
