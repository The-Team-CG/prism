import type {
  OpsDocument,
  OpsEvent,
  OpsFloorPlanDraft,
  OpsPaymentMilestone,
  OpsPaymentRecord,
  OpsPostEventDocument,
} from '@prisma/client';
import {
  AI_CHANGE_IMPACT_FEATURE,
  AI_EVENT_DAY_FEATURE,
  AI_REPEAT_PROBLEMS_FEATURE,
  AI_RISK_CHECK_FEATURE,
  AI_SMALL_JOBS_FEATURE,
  AI_STAGE_TARGETS_FEATURE,
  changeImpactFactsSchema,
  pareCandidateSchema,
  supplierProblemFactsSchema,
  riskCheckFactsSchema,
  aiActionLabel,
  aiEventDayWords,
  aiQuoteReminderWords,
  aiRepeatProblemWords,
  aiRiskCheckWords,
  aiStageTargetWords,
  aiChangeImpactWords,
  inquiryStillReviewingText,
  stageTargetDueAt,
  aiProposedActionsSchema,
  type AiAction,
  type AiSuggestionTopic,
  type PrismAiSuggestionEvidence,
  type PrismAiSuggestionMessage,
  type PrismClientActionItem,
  type PrismCommandInboxItem,
  type PrismCommandInboxSeverity,
  type PrismPmcmEventAttention,
  type ProposalRevisionArea,
} from '@prism/types';
import { toClientChangeRequest, type ClientChangeRequestSource } from '@prism/contexts/event-lifecycle';
import { isPrimaryClientContact, MAX_PROPOSAL_REVISIONS, quoteReminderNotice, quoteRequestNotice } from '@prism/contexts/commercial';
import type {
  PmcmInboxBillingCorrection,
  PmcmInboxBillingDispute,
  PmcmInboxCoordinatorAssignment,
  PmcmInboxEvent,
  PmcmInboxEventDayTask,
  PmcmInboxFileReview,
  PmcmInboxFloorPlanDraft,
  PmcmInboxInquiry,
  PmcmInboxPaymentMilestone,
  PmcmInboxPostEventDocument,
  PmcmInboxQuoteRequest,
  PmcmInboxReceiptToVerify,
  PmcmInboxSupplierPayout,
  PmcmInboxUrgentIssue,
} from '../queries/pmcm-command-inbox.types';

type EventRef = PmcmInboxEvent;
type ClientEventRef = EventRef &
  Partial<Pick<OpsEvent, 'actualEndedAt' | 'archived' | 'proposalClientStatus' | 'proposalReviewedAt' | 'proposalRevisionCount' | 'inquiryId' | 'clientPortalStatus'>> & {
    inquiry?: { email: string } | null;
  };
type BriefingRef = { eventId: string };
type BillingStatementRef = { id: string; eventId: string; status: string; number: string };
type CloseoutResponseRef = { eventId: string };
export type ClientChangeRequestRef = ClientChangeRequestSource & { eventId: string };
export type ClientAddendumActionRef = {
  id: string;
  eventId: string;
  versionNumber: number;
  title: string;
  financialDelta: number;
  issuedAt: Date;
  conformeExecution: { status: string; completedAt: Date | null } | null;
};
export type ClientScopeChangeRef = { id: string; eventId: string; title: string; status: string; clientResponse: string | null; decidedAt: Date | null };
export type ClientProposalVersionRef = { eventId: string; versionNumber: number; revisionNote: string; issuedAt: Date | null };

const DOCUMENT_ACTION_STATUSES = ['needs_update', 'pending', 'rejected'];
const FLOORPLAN_DRAFT_ACTION_STATUSES = ['submitted', 'in_review'];
const CLOSED_QUOTE_REQUEST_STATUSES = ['selected', 'closed', 'cancelled'];
const SETTLED_COORDINATOR_STATUSES = ['acknowledged', 'confirmed', 'checked_in', 'completed'];
const CLOSED_LIVE_OPS_STATUSES = ['done', 'resolved', 'cancelled', 'closed'];
export const CLIENT_CHANGE_DECISION_REVIEW_DAYS = 14;

export function toIso(value?: Date | string | null) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return value.toISOString();
}

export function isPast(value?: Date | string | null) {
  if (!value) return false;
  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(time) && time < Date.now();
}

export function dateRank(value?: string | null) {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : Number.MAX_SAFE_INTEGER;
}

export function priorityRank(priority: PrismCommandInboxSeverity) {
  const ranks: Record<PrismCommandInboxSeverity, number> = {
    critical: 0,
    warning: 1,
    attention: 2,
    info: 3,
  };
  return ranks[priority];
}

export function emptyInboxPayload() {
  return {
    generatedAt: new Date().toISOString(),
    counts: { critical: 0, warning: 0, attention: 0, info: 0 },
    items: [] as PrismClientActionItem[],
  };
}

export function countByPriority(items: Array<{ priority: PrismCommandInboxSeverity }>) {
  return {
    critical: items.filter((item) => item.priority === 'critical').length,
    warning: items.filter((item) => item.priority === 'warning').length,
    attention: items.filter((item) => item.priority === 'attention').length,
    info: items.filter((item) => item.priority === 'info').length,
  };
}

export function countBySeverity(items: Array<{ severity: PrismCommandInboxSeverity }>) {
  return {
    critical: items.filter((item) => item.severity === 'critical').length,
    warning: items.filter((item) => item.severity === 'warning').length,
    attention: items.filter((item) => item.severity === 'attention').length,
    info: items.filter((item) => item.severity === 'info').length,
  };
}

function eventById<T extends { id: string }>(events: T[], eventId: string) {
  return events.find((item) => item.id === eventId);
}

export function collectClientActionItems(input: {
  visibleEvents: ClientEventRef[];
  briefings: BriefingRef[];
  documents: OpsDocument[];
  floorPlanDrafts: OpsFloorPlanDraft[];
  billingStatements: BillingStatementRef[];
  paymentMilestones: OpsPaymentMilestone[];
  paymentRecords: OpsPaymentRecord[];
  postEventDocuments: OpsPostEventDocument[];
  closeoutResponses?: CloseoutResponseRef[];
  changeRequests?: ClientChangeRequestRef[];
  scopeChanges?: ClientScopeChangeRef[];
  addenda?: ClientAddendumActionRef[];
  proposalVersions?: ClientProposalVersionRef[];
  conformesAwaitingSignature?: Array<{ inquiryId: string; createdAt: Date }>;
  actorEmail?: string | null;
  now?: Date;
}): PrismClientActionItem[] {
  const now = input.now ?? new Date();
  const items = [
    ...collectClientEventActionItems(input.visibleEvents, new Set(input.briefings.map((briefing) => briefing.eventId))),
    ...collectClientBillingActionItems(input.paymentMilestones, input.visibleEvents, input.paymentRecords),
    ...collectClientDocumentActionItems(input.documents, input.visibleEvents),
    ...collectClientProposalActionItems({
      documents: input.documents,
      versions: input.proposalVersions ?? [],
      events: input.visibleEvents,
      actorEmail: input.actorEmail ?? null,
    }),
    ...collectClientFloorplanDraftActionItems(input.floorPlanDrafts, input.visibleEvents),
    ...collectClientBillingStatementActionItems(input.billingStatements, input.visibleEvents),
    ...collectClientClosureActionItems(input.postEventDocuments, input.visibleEvents),
    ...collectClientFeedbackActionItems(input.visibleEvents, new Set((input.closeoutResponses ?? []).map((row) => row.eventId))),
    ...collectClientChangeRequestItems(input.changeRequests ?? [], input.visibleEvents, now),
    ...collectClientScopeChangeItems(input.scopeChanges ?? [], input.visibleEvents),
    ...collectClientAddendumActionItems(input.addenda ?? [], input.visibleEvents, now),
    ...collectClientConformeActionItems(input.conformesAwaitingSignature ?? [], input.visibleEvents),
  ];
  items.sort((left, right) => {
    const priority = priorityRank(left.priority) - priorityRank(right.priority);
    if (priority !== 0) return priority;
    const due = (left.dueAt ?? '').localeCompare(right.dueAt ?? '');
    if (due !== 0) return due;
    return left.id.localeCompare(right.id);
  });
  return items;
}

function collectClientAddendumActionItems(addenda: ClientAddendumActionRef[], events: ClientEventRef[], now: Date) {
  const items: PrismClientActionItem[] = [];
  const settledSince = now.getTime() - CLIENT_CHANGE_DECISION_REVIEW_DAYS * DAY_MS;
  for (const addendum of addenda) {
    const event = eventById(events, addendum.eventId);
    const execution = addendum.conformeExecution;
    if (!event || event.archived || !execution) continue;
    const base = {
      id: `addendum:${addendum.id}`,
      kind: 'addendum' as const,
      eventId: event.id,
      eventName: event.eventName,
      href: `/dashboard/events/${event.id}/conforme?addendum=${encodeURIComponent(addendum.id)}`,
    };
    if (execution.status === 'awaiting_client') {
      items.push({
        ...base,
        stage: 'needs_client',
        priority: 'attention',
        label: `Sign addendum ${addendum.versionNumber}: ${addendum.title}`,
        description: 'PMCM has signed it. Your signature completes it.',
        status: 'awaiting_client',
        decision: { kind: 'addendum', addendumId: addendum.id, versionNumber: addendum.versionNumber, financialDelta: addendum.financialDelta },
      });
    } else if (execution.status === 'completed' && execution.completedAt && execution.completedAt.getTime() >= settledSince) {
      items.push({
        ...base,
        stage: 'done',
        priority: 'info',
        label: `Addendum ${addendum.versionNumber} in effect`,
        description: `${addendum.title} is signed by you and PMCM.`,
        status: 'completed',
        decidedAt: toIso(execution.completedAt),
      });
    }
  }
  return items;
}

function collectClientConformeActionItems(conformes: Array<{ inquiryId: string; createdAt: Date }>, events: ClientEventRef[]) {
  const sentByInquiry = new Map(conformes.map((conforme) => [conforme.inquiryId, conforme.createdAt]));
  return events.flatMap((event): PrismClientActionItem[] => {
    const sentAt = event.inquiryId ? sentByInquiry.get(event.inquiryId) : undefined;
    if (!sentAt || event.archived || event.clientPortalStatus === 'unlocked') return [];
    return [{
      id: `conforme:${event.id}`, stage: 'needs_client', kind: 'conforme', priority: 'attention',
      label: 'Sign the conforme',
      description: `PMCM signed the conforme for ${event.eventName}. Signing it confirms your event and opens your full event workspace.`,
      status: 'awaiting_client', eventId: event.id, eventName: event.eventName, href: `/dashboard/events/${event.id}/conforme`,
    }];
  });
}

function collectClientEventActionItems(events: ClientEventRef[], briefingEventIds: Set<string>) {
  const items: PrismClientActionItem[] = [];
  for (const event of events) {
    items.push(...clientEventActionItems(event, briefingEventIds));
  }
  return items;
}

function clientEventActionItems(event: ClientEventRef, briefingEventIds: Set<string>): PrismClientActionItem[] {
  const items: PrismClientActionItem[] = [];
  if (event.archived || event.actualEndedAt || ['completed', 'closed', 'cancelled'].includes(event.status)) return items;
  if (!briefingEventIds.has(event.id)) {
    items.push({
      id: `briefing:${event.id}`,
      stage: 'needs_client',
      kind: 'briefing',
      priority: 'attention',
      label: 'Complete event briefing',
      description: `Share venue, guest count, budget, and service requirements for ${event.eventName}.`,
      status: 'missing',
      eventId: event.id,
      eventName: event.eventName,
      href: `/dashboard/events/${event.id}/briefing`,
    });
  }

  if (event.floorPlanStatus === 'in_review') {
    items.push({
      id: `floorplan:review:${event.id}`,
      stage: 'needs_client',
      kind: 'floorplan',
      priority: 'attention',
      label: 'Review official floorplan',
      description: `PMCM submitted the official layout for ${event.eventName}.`,
      status: event.floorPlanStatus,
      eventId: event.id,
      eventName: event.eventName,
      href: `/dashboard/events/${event.id}/floor-plan`,
    });
  } else if (event.floorPlanStatus === 'not_started') {
    items.push({
      id: `floorplan:preferences:${event.id}`,
      stage: 'needs_client',
      kind: 'floorplan',
      priority: 'info',
      label: 'Submit layout preferences',
      description: `Share layout requirements before PMCM prepares the official floorplan for ${event.eventName}.`,
      status: event.floorPlanStatus,
      eventId: event.id,
      eventName: event.eventName,
      href: `/dashboard/events/${event.id}/floor-plan`,
    });
  }

  return items;
}

const CLIENT_PAYMENT_DUE_SOON_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const peso = (amount: number) => `₱${Math.max(0, Math.round(amount)).toLocaleString('en-PH')}`;
const shortDate = (value: Date | string) => new Intl.DateTimeFormat('en-PH', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' }).format(new Date(value));

type OpenPayment = { label: string; remaining: number; dueDate: Date | string; overdue: boolean };

function openClientPayment(payment: OpsPaymentMilestone, paymentRecords: OpsPaymentRecord[]): OpenPayment | null {
  if (payment.status === 'paid' || payment.supersededAt) return null;
  const paid = paymentRecords.filter((record) => record.milestoneId === payment.id).reduce((sum, record) => sum + Number(record.amountReceived ?? 0), 0);
  const remaining = Number(payment.amount ?? 0) - paid;
  if (remaining <= 0) return null;
  const due = new Date(payment.dueDate).getTime();
  if (!Number.isFinite(due) || due - Date.now() > CLIENT_PAYMENT_DUE_SOON_DAYS * DAY_MS) return null;
  return { label: payment.label, remaining, dueDate: payment.dueDate, overdue: isPast(payment.dueDate) };
}

function collectClientBillingActionItems(
  payments: OpsPaymentMilestone[],
  events: EventRef[],
  paymentRecords: OpsPaymentRecord[],
) {
  const byEvent = new Map<string, OpenPayment[]>();
  for (const payment of payments) {
    const open = openClientPayment(payment, paymentRecords);
    if (open) byEvent.set(payment.eventId, [...(byEvent.get(payment.eventId) ?? []), open]);
  }
  const items: PrismClientActionItem[] = [];
  for (const [eventId, open] of byEvent) {
    const event = eventById(events, eventId);
    if (event) items.push(clientBillingActionItem(event, open));
  }
  return items;
}

function clientBillingActionItem(event: EventRef, open: OpenPayment[]): PrismClientActionItem {
  const sorted = [...open].sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  const overdue = sorted.filter((payment) => payment.overdue);
  const soon = sorted.filter((payment) => !payment.overdue);
  const parts: string[] = [];
  if (overdue.length > 0) parts.push(`${peso(overdue.reduce((sum, payment) => sum + payment.remaining, 0))} overdue (${overdue.map((payment) => payment.label).join(', ')})`);
  for (const payment of soon) parts.push(`${peso(payment.remaining)} due ${shortDate(payment.dueDate)} (${payment.label})`);
  return {
    id: `billing:${event.id}`,
    stage: 'needs_client',
    kind: 'billing',
    priority: overdue.length > 0 ? 'critical' : 'warning',
    label: overdue.length > 0 ? 'Payment overdue' : 'Payment due soon',
    description: `${parts.join(' · ')}.`,
    status: overdue.length > 0 ? 'overdue' : 'due_soon',
    eventId: event.id,
    eventName: event.eventName,
    dueAt: toIso(sorted[0].dueDate),
    href: `/dashboard/events/${event.id}/billing`,
  };
}

function collectClientDocumentActionItems(documents: OpsDocument[], events: EventRef[]) {
  const items: PrismClientActionItem[] = [];
  for (const document of documents) {
    const item = clientDocumentActionItem(document, events);
    if (item) items.push(item);
  }
  return items;
}

function clientDocumentActionItem(document: OpsDocument, events: EventRef[]): PrismClientActionItem | null {
  if (!DOCUMENT_ACTION_STATUSES.includes(document.status)) return null;
  const event = eventById(events, document.eventId);
  if (!event) return null;
  return {
    id: `document:${document.id}`,
    stage: document.status === 'pending' ? 'to_review' : 'needs_client',
    kind: 'document',
    priority: document.status === 'rejected' ? 'warning' : 'attention',
    label: document.status === 'pending' ? 'Document available to review' : 'Document needs an update',
    description: `${document.fileName} is ${document.status.replaceAll('_', ' ')}.`,
    status: document.status,
    eventId: event.id,
    eventName: event.eventName,
    href: `/dashboard/events/${event.id}/documents`,
  };
}

function collectClientFloorplanDraftActionItems(drafts: OpsFloorPlanDraft[], events: EventRef[]) {
  const items: PrismClientActionItem[] = [];
  for (const draft of drafts) {
    const item = clientFloorplanDraftActionItem(draft, events);
    if (item) items.push(item);
  }
  return items;
}

function clientFloorplanDraftActionItem(draft: OpsFloorPlanDraft, events: EventRef[]): PrismClientActionItem | null {
  if (!FLOORPLAN_DRAFT_ACTION_STATUSES.includes(draft.status)) return null;
  const event = eventById(events, draft.eventId);
  if (!event) return null;
  const preference = draft.sourceType === 'client_preference';
  if (!preference && event.floorPlanStatus === 'in_review') return null;
  return {
    id: `floorplan:${preference ? 'preference' : 'draft'}:${draft.id}`,
    stage: preference ? 'with_pmcm' : 'needs_client',
    kind: 'floorplan',
    priority: 'attention',
    label: preference ? 'Layout preferences awaiting PMCM review' : 'Review official floorplan',
    description: preference ? `Your preferences for ${event.eventName} have been sent to PMCM.` : `${draft.name} is available for your review.`,
    status: draft.status,
    eventId: event.id,
    eventName: event.eventName,
    href: `/dashboard/events/${event.id}/floor-plan`,
  };
}

function collectClientBillingStatementActionItems(statements: BillingStatementRef[], events: EventRef[]) {
  const items: PrismClientActionItem[] = [];
  for (const statement of statements) {
    const item = clientBillingStatementActionItem(statement, events);
    if (item) items.push(item);
  }
  return items;
}

function clientBillingStatementActionItem(
  statement: BillingStatementRef,
  events: EventRef[],
): PrismClientActionItem | null {
  if (statement.status !== 'issued') return null;
  const event = eventById(events, statement.eventId);
  if (!event) return null;
  return {
    id: `approval:billing:${statement.id}`,
    stage: 'to_review',
    kind: 'approval',
    priority: 'info',
    label: 'Billing statement available',
    description: `${statement.number} is ready for ${event.eventName}.`,
    status: statement.status,
    eventId: event.id,
    eventName: event.eventName,
    href: `/dashboard/events/${event.id}/billing`,
  };
}

function latestIssuedProposalDocuments(documents: OpsDocument[]) {
  const latest = new Map<string, OpsDocument>();
  for (const document of documents) {
    if (document.status !== 'issued' || !['proposal', 'ce_proposal', 'briefing_proposal'].includes(document.type)) continue;
    const previous = latest.get(document.eventId);
    if (!previous || document.uploadedAt > previous.uploadedAt ||
      (document.uploadedAt.getTime() === previous.uploadedAt.getTime() && document.id > previous.id)) latest.set(document.eventId, document);
  }
  return latest;
}

function latestIssuedProposalVersions(versions: ClientProposalVersionRef[]) {
  const latest = new Map<string, ClientProposalVersionRef>();
  for (const version of versions) {
    if (!version.issuedAt) continue;
    const previous = latest.get(version.eventId);
    if (!previous || version.versionNumber > previous.versionNumber) latest.set(version.eventId, version);
  }
  return latest;
}

type ClientProposalItemBase = Pick<PrismClientActionItem, 'kind' | 'eventId' | 'eventName' | 'href'>;

function settledProposalItem(event: ClientEventRef, base: ClientProposalItemBase): PrismClientActionItem | null {
  const status = event.proposalClientStatus ?? 'pending';
  if (status === 'approved') {
    return {
      ...base, id: `approval:proposal-approved:${event.id}`, stage: 'done', priority: 'info', status: 'approved',
      label: 'Proposal approved', description: `${event.clientName} approved the proposal.`,
      decidedAt: toIso(event.proposalReviewedAt),
    };
  }
  if (status !== 'revision_requested') return null;
  const requested = event.proposalReviewedAt ? ` on ${shortDate(event.proposalReviewedAt)}` : '';
  return {
    ...base, id: `approval:proposal-revision:${event.id}`, stage: 'with_pmcm', priority: 'info', status: 'revision_requested',
    label: 'Proposal changes requested', description: `${event.clientName} asked for changes${requested}. PMCM is preparing a new version.`,
  };
}

function issuedProposalItem(
  event: ClientEventRef,
  base: ClientProposalItemBase,
  document: OpsDocument,
  version: ClientProposalVersionRef,
  actorEmail: string | null,
): PrismClientActionItem {
  const decider = { name: event.clientName, isYou: isPrimaryClientContact(actorEmail, event.inquiry?.email ?? '') };
  return {
    ...base,
    id: `approval:proposal:${document.id}`,
    stage: decider.isYou ? 'needs_client' : 'to_review',
    priority: decider.isYou ? 'attention' : 'info',
    status: 'issued',
    label: `Review proposal version ${version.versionNumber}`,
    description: decider.isYou
      ? `Approving moves ${event.eventName} into planning.`
      : `${decider.name} is the primary contact and decides on this proposal. You can read it and comment.`,
    decision: {
      kind: 'proposal',
      versionNumber: version.versionNumber,
      changeNote: version.revisionNote,
      revisionsLeft: Math.max(0, MAX_PROPOSAL_REVISIONS - (event.proposalRevisionCount ?? 0)),
      decider,
    },
  };
}

const proposalClosed = (event: ClientEventRef) => event.archived || Boolean(event.actualEndedAt) || ['completed', 'closed', 'cancelled'].includes(event.status);

function collectClientProposalActionItems(input: {
  documents: OpsDocument[];
  versions: ClientProposalVersionRef[];
  events: ClientEventRef[];
  actorEmail: string | null;
}): PrismClientActionItem[] {
  const documents = latestIssuedProposalDocuments(input.documents);
  const versions = latestIssuedProposalVersions(input.versions);
  return input.events.flatMap((event): PrismClientActionItem[] => {
    if (proposalClosed(event)) return [];
    const base: ClientProposalItemBase = { kind: 'approval', eventId: event.id, eventName: event.eventName, href: `/dashboard/events/${event.id}/proposal` };
    const settled = settledProposalItem(event, base);
    if (settled) return [settled];
    const document = documents.get(event.id);
    const version = versions.get(event.id);
    return document && version ? [issuedProposalItem(event, base, document, version, input.actorEmail)] : [];
  });
}

function collectClientClosureActionItems(documents: OpsPostEventDocument[], events: ClientEventRef[]) {
  const items: PrismClientActionItem[] = [];
  for (const document of documents) {
    const item = clientClosureActionItem(document, events);
    if (item) items.push(item);
  }
  return items;
}

function clientClosureActionItem(document: OpsPostEventDocument, events: ClientEventRef[]): PrismClientActionItem | null {
  if (document.status !== 'submitted' || document.clientAcknowledgedAt) return null;
  const event = eventById(events, document.eventId);
  if (!event || !event.actualEndedAt || event.archived) return null;
  return {
    id: `closure:${document.id}`,
    stage: 'needs_client',
    kind: 'closure',
    priority: 'attention',
    label: `Acknowledge deliverable: ${document.title}`,
    description: `PMCM marked ${document.title} as delivered. Review the handoff and acknowledge receipt.`,
    status: document.status,
    eventId: event.id,
    eventName: event.eventName,
    href: `/dashboard/events/${event.id}/summary`,
  };
}

function collectClientFeedbackActionItems(events: ClientEventRef[], respondedEventIds: Set<string>) {
  const items: PrismClientActionItem[] = [];
  for (const event of events) {
    if (!event.actualEndedAt || event.archived || respondedEventIds.has(event.id)) continue;
    items.push({
      id: `feedback:${event.id}`,
      stage: 'needs_client',
      kind: 'feedback',
      priority: 'attention',
      label: 'Share event feedback',
      description: `Tell PMCM how ${event.eventName} went.`,
      status: 'awaiting_feedback',
      eventId: event.id,
      eventName: event.eventName,
      href: `/dashboard/events/${event.id}/summary`,
    });
  }
  return items;
}

function collectClientChangeRequestItems(requests: ClientChangeRequestRef[], events: ClientEventRef[], now: Date) {
  const items: PrismClientActionItem[] = [];
  const reviewSince = now.getTime() - CLIENT_CHANGE_DECISION_REVIEW_DAYS * 24 * 60 * 60 * 1000;
  for (const request of requests) {
    const event = eventById(events, request.eventId);
    if (!event) continue;
    if (request.decidedAt && request.decidedAt.getTime() < reviewSince) continue;
    const projection = toClientChangeRequest(request);
    const copy: Record<typeof projection.status, Pick<PrismClientActionItem, 'stage' | 'priority' | 'label' | 'description'>> = {
      under_review: { stage: 'with_pmcm', priority: 'info', label: 'Change request under review', description: `PMCM is reviewing: ${projection.requestedChange}` },
      approved: { stage: 'to_review', priority: 'info', label: 'Change request approved', description: `PMCM approved: ${projection.requestedChange}` },
      not_approved: { stage: 'to_review', priority: 'attention', label: 'Change request not approved', description: `Read PMCM's answer on: ${projection.requestedChange}` },
    };
    items.push({
      id: `change-request:${projection.id}`,
      kind: 'change_request',
      ...copy[projection.status],
      decidedAt: toIso(request.decidedAt),
      status: projection.status,
      eventId: event.id,
      eventName: event.eventName,
      href: `/dashboard/events/${event.id}/changes`,
    });
  }
  return items;
}

const SCOPE_CHANGE_VIEW: Record<'approved' | 'rejected' | 'pending', { stage: PrismClientActionItem['stage']; priority: PrismClientActionItem['priority']; status: string; label: (title: string) => string }> = {
  approved: { stage: 'to_review', priority: 'info', status: 'approved', label: (title) => `Change approved: ${title}` },
  rejected: { stage: 'to_review', priority: 'attention', status: 'not_approved', label: (title) => `Change not approved: ${title}` },
  pending: { stage: 'with_pmcm', priority: 'info', status: 'under_review', label: (title) => title },
};

function scopeChangeItem(request: ClientScopeChangeRef, event: ClientEventRef): PrismClientActionItem {
  const decided = request.status === 'approved' || request.status === 'rejected';
  const view = SCOPE_CHANGE_VIEW[decided ? request.status as 'approved' | 'rejected' : 'pending'];
  const response = request.clientResponse?.trim();
  const answered = response ? `PMCM: ${response}` : 'PMCM answered your change request.';
  return {
    id: `scope-change:${request.id}`,
    kind: 'change_request',
    stage: view.stage,
    priority: view.priority,
    label: view.label(request.title),
    description: decided ? answered : 'PMCM is reviewing your change request.',
    status: view.status,
    decidedAt: toIso(request.decidedAt),
    eventId: event.id,
    eventName: event.eventName,
    href: `/dashboard/events/${event.id}/changes`,
  };
}

function collectClientScopeChangeItems(requests: ClientScopeChangeRef[], events: ClientEventRef[]) {
  return requests.flatMap((request) => {
    const event = eventById(events, request.eventId);
    return event && request.status !== 'withdrawn' ? [scopeChangeItem(request, event)] : [];
  });
}

export const EVENT_ATTENTION_TOP = 3;

export function groupInboxItemsByEvent(items: PrismCommandInboxItem[], top = EVENT_ATTENTION_TOP): PrismPmcmEventAttention[] {
  const byEvent = new Map<string, PrismCommandInboxItem[]>();
  for (const item of items) {
    if (!item.eventId) continue;
    const list = byEvent.get(item.eventId) ?? [];
    list.push(item);
    byEvent.set(item.eventId, list);
  }
  return [...byEvent].map(([eventId, list]) => ({ eventId, counts: countBySeverity(list), top: list.slice(0, top), total: list.length }));
}

export function collectPmcmCommandInboxItems(input: {
  inquiries: PmcmInboxInquiry[];
  events: EventRef[];
  paymentMilestones: PmcmInboxPaymentMilestone[];
  quoteRequests: PmcmInboxQuoteRequest[];
  coordinatorAssignments: PmcmInboxCoordinatorAssignment[];
  floorPlanDrafts: PmcmInboxFloorPlanDraft[];
  postEventDocuments: PmcmInboxPostEventDocument[];
  eventDayTasks?: PmcmInboxEventDayTask[];
  urgentIssues?: PmcmInboxUrgentIssue[];
  fileReviews?: PmcmInboxFileReview[];
  finance?: PmcmInboxFinance;
  clientDecisions?: PmcmInboxClientDecisions;
  suggestions?: PmcmInboxSuggestion[];
  doneForYou?: PmcmInboxDoneForYou[];
  now?: Date;
}): PrismCommandInboxItem[] {
  const eventsById = new Map(input.events.map((event) => [event.id, event]));
  const items = [
    ...collectDoneForYouInboxItems(input.doneForYou ?? [], eventsById),
    ...collectSuggestionInboxItems(input.suggestions ?? [], eventsById, input.now ?? new Date()),
    ...collectClientDecisionInboxItems(input.clientDecisions, eventsById, input.now ?? new Date()),
    ...collectLiveOpsTaskInboxItems(input.eventDayTasks ?? [], eventsById),
    ...collectLiveOpsIssueInboxItems(input.urgentIssues ?? [], eventsById),
    ...collectInquiryInboxItems(input.inquiries, input.now ?? new Date()),
    ...collectEventFloorplanInboxItems(input.events),
    ...collectBillingInboxItems(input.paymentMilestones, eventsById),
    ...collectSupplierInboxItems(input.quoteRequests, eventsById),
    ...collectCoordinatorInboxItems(input.coordinatorAssignments, eventsById),
    ...collectFloorplanDraftInboxItems(input.floorPlanDrafts, eventsById),
    ...collectClosureInboxItems(input.postEventDocuments, eventsById),
    ...collectFileReviewInboxItems(input.fileReviews ?? [], eventsById),
    ...collectFinanceInboxItems(input.finance, eventsById),
  ];
  items.sort((left, right) => {
    const severity = priorityRank(left.severity) - priorityRank(right.severity);
    if (severity !== 0) return severity;
    const date = dateRank(left.dueAt ?? left.createdAt) - dateRank(right.dueAt ?? right.createdAt);
    return date !== 0 ? date : left.id.localeCompare(right.id);
  });
  return items;
}

export type PmcmInboxSuggestion = {
  id: string;
  eventId: string | null;
  featureName: string;
  proposedActions: unknown;
  changeType?: string | null;
  facts?: unknown;
  expiresAt: Date | null;
  requestedAt: Date;
  withdrawn: { supplierName: string; category: string } | null;
  categoryNames: ReadonlyMap<string, string>;
};

const SUGGESTION_SOON_MS = DAY_MS;
const QUOTE_REQUEST_LINK_TEXT = '[link to the request]';

function suggestionMessage(action: AiAction, categoryNames: ReadonlyMap<string, string>): PrismAiSuggestionMessage | null {
  switch (action.kind) {
    case 'request_supplier_quote':
      return {
        recipient: action.supplierName,
        channels: 'Email and Viber',
        text: quoteRequestNotice({ category: categoryNames.get(action.categoryId) ?? 'supplier', link: QUOTE_REQUEST_LINK_TEXT, invited: false, fileCount: 0 }),
      };
    case 'remind_supplier_to_quote':
      return {
        recipient: action.supplierName,
        channels: 'Email and Viber',
        text: quoteReminderNotice({
          category: action.category,
          due: new Date(action.dueAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' }),
          link: QUOTE_REQUEST_LINK_TEXT,
        }),
      };
    case 'tell_client_still_reviewing':
      return { recipient: action.clientName, channels: 'Email', text: inquiryStillReviewingText(action.eventName, action.replyBy) };
    case 'log_urgent_issue':
    case 'ask_to_call_supplier':
    case 'start_change_review':
    case 'record_supplier_problem':
    case 'raise_event_risk':
      return null;
  }
}

type SuggestionWords = { label: string; why: string };

function actionWords(action: AiAction): SuggestionWords | null {
  switch (action.kind) {
    case 'remind_supplier_to_quote':
      return aiQuoteReminderWords(action);
    case 'record_supplier_problem':
      return aiRepeatProblemWords(action);
    case 'raise_event_risk':
      return aiRiskCheckWords(action);
    case 'tell_client_still_reviewing':
      return aiStageTargetWords(action);
    case 'start_change_review':
      return aiChangeImpactWords(action);
    default:
      return null;
  }
}

function pareWords(suggestion: PmcmInboxSuggestion, actions: AiAction[]): SuggestionWords {
  const candidate = actions.find((action) => action.kind === 'request_supplier_quote')?.supplierName;
  const withdrawn = suggestion.withdrawn;
  return {
    label: withdrawn ? `Replace ${withdrawn.supplierName}` : 'Replace a withdrawn supplier',
    why: `${withdrawn ? `${withdrawn.supplierName} withdrew from ${withdrawn.category}.` : 'A supplier withdrew.'}${candidate ? ` P.R.I.S.M ranked ${candidate} as the best replacement for this event.` : ''}`,
  };
}

function suggestionWords(suggestion: PmcmInboxSuggestion, actions: AiAction[]): SuggestionWords {
  if (suggestion.featureName === AI_EVENT_DAY_FEATURE) return aiEventDayWords(suggestion.facts);
  if (suggestion.featureName === 'PARE') return pareWords(suggestion, actions);
  return actions.map(actionWords).find((words) => words !== null) ?? { label: 'Suggestion from P.R.I.S.M', why: '' };
}

const SUGGESTION_TOPIC: Record<string, AiSuggestionTopic> = {
  [AI_EVENT_DAY_FEATURE]: 'late_supplier',
  [AI_SMALL_JOBS_FEATURE]: 'quote_reminder',
  [AI_REPEAT_PROBLEMS_FEATURE]: 'repeat_problems',
  [AI_RISK_CHECK_FEATURE]: 'risk',
  [AI_STAGE_TARGETS_FEATURE]: 'inquiry_reply',
  [AI_CHANGE_IMPACT_FEATURE]: 'change',
  PARE: 'replacement',
};

function suggestionEvidence(suggestion: PmcmInboxSuggestion, actions: AiAction[]): PrismAiSuggestionEvidence | null {
  const [action] = actions;
  if (action?.kind === 'raise_event_risk') {
    const facts = riskCheckFactsSchema.safeParse(suggestion.facts).data;
    return facts ? { kind: 'risk', fromLevel: action.fromLevel, level: action.level, reasons: facts.reasons } : null;
  }
  if (action?.kind === 'start_change_review') {
    const facts = changeImpactFactsSchema.safeParse(suggestion.facts).data;
    return facts ? { kind: 'change', title: action.title, impacts: action.impacts, suppliers: facts.suppliers, unpaid: facts.unpaid, frozen: facts.frozen } : null;
  }
  if (action?.kind === 'record_supplier_problem') {
    const facts = supplierProblemFactsSchema.safeParse(suggestion.facts).data;
    return facts ? { kind: 'repeat_problems', supplierName: facts.supplierName, category: facts.category, incidents: facts.incidents } : null;
  }
  if (suggestion.featureName === 'PARE') {
    const candidates = pareCandidateSchema.array().safeParse((suggestion.facts as { candidates?: unknown } | null)?.candidates).data;
    return candidates?.length
      ? {
        kind: 'replacement',
        withdrawn: suggestion.withdrawn,
        candidates: candidates.slice(0, REPLACEMENT_CANDIDATES_SHOWN).map((candidate) => ({
          supplierName: candidate.supplierName, tier: candidate.tier, reliability: candidate.reliabilityScore, priorPmcmEvents: candidate.priorPmcmEvents, reason: candidate.reason,
        })),
      }
      : null;
  }
  return null;
}

const REPLACEMENT_CANDIDATES_SHOWN = 3;

function suggestionAbout(actions: AiAction[]): string | null {
  const [action] = actions;
  if (action?.kind === 'tell_client_still_reviewing') return `${action.eventName} inquiry`;
  if (action?.kind === 'record_supplier_problem') return `Supplier · ${action.supplierName}`;
  return null;
}

function collectSuggestionInboxItems(suggestions: PmcmInboxSuggestion[], eventsById: Map<string, EventRef>, now: Date): PrismCommandInboxItem[] {
  return suggestions.flatMap((suggestion) => {
    const parsed = aiProposedActionsSchema.safeParse(suggestion.proposedActions);
    if (!parsed.success || parsed.data.length === 0) return [];
    const event = suggestion.eventId ? eventsById.get(suggestion.eventId) : undefined;
    if (suggestion.eventId && !event) return [];
    const { label, why } = suggestionWords(suggestion, parsed.data);
    const decideBy = toIso(suggestion.expiresAt);
    const soon = suggestion.expiresAt !== null && suggestion.expiresAt.getTime() - now.getTime() <= SUGGESTION_SOON_MS;
    const severity = suggestion.changeType === 'emergency' ? 'critical' as const : soon ? 'warning' as const : 'attention' as const;
    return [{
      id: `suggestion:${suggestion.id}`,
      kind: 'suggestion' as const,
      severity,
      label,
      description: why,
      status: 'pending',
      eventId: event?.id ?? null,
      eventName: event?.eventName ?? null,
      clientName: event?.clientName ?? null,
      dueAt: decideBy,
      createdAt: toIso(suggestion.requestedAt),
      suggestion: {
        topic: SUGGESTION_TOPIC[suggestion.featureName] ?? 'other',
        about: suggestionAbout(parsed.data),
        why,
        evidence: suggestionEvidence(suggestion, parsed.data),
        decideBy,
        steps: parsed.data.map((action, step) => ({ step, label: aiActionLabel(action), message: suggestionMessage(action, suggestion.categoryNames) })),
      },
    }];
  });
}

export type PmcmInboxDoneForYou = { id: string; eventId: string | null; proposedActions: unknown; approvedAt: Date | null };

function collectDoneForYouInboxItems(rows: PmcmInboxDoneForYou[], eventsById: Map<string, EventRef>): PrismCommandInboxItem[] {
  return rows.flatMap((row) => {
    const parsed = aiProposedActionsSchema.safeParse(row.proposedActions);
    if (!parsed.success || parsed.data.length === 0) return [];
    const event = row.eventId ? eventsById.get(row.eventId) : undefined;
    return [{
      id: `done-for-you:${row.id}`,
      kind: 'done_for_you' as const,
      severity: 'info' as const,
      label: parsed.data.map(aiActionLabel).join(' · '),
      description: 'P.R.I.S.M did this on its own. It only does small, safe jobs that PMCM allows in Settings › Assistant.',
      status: 'done',
      eventId: event?.id ?? row.eventId,
      eventName: event?.eventName ?? null,
      clientName: event?.clientName ?? null,
      createdAt: toIso(row.approvedAt),
    }];
  });
}

export type PmcmInboxClientDecisions = {
  revisionRequests: Array<{ eventId: string; requestedAt: Date | null; note: string; areas: ProposalRevisionArea[] }>;
  proposalsAwaitingClient: Array<{ eventId: string; versionNumber: number; issuedAt: Date }>;
  unsignedAddenda: Array<{ eventId: string; addendumId: string; versionNumber: number; title: string; sentAt: Date }>;
};

const REVISION_AREA_LABELS: Record<ProposalRevisionArea, string> = {
  venue: 'Venue', styling: 'Styling', budget: 'Budget', program: 'Program', guest_count: 'Guest count', suppliers: 'Suppliers', other: 'Other',
};

const wholeDaysSince = (from: Date, now: Date) => Math.max(0, Math.floor((now.getTime() - from.getTime()) / DAY_MS));

const decisionEventFields = (event: EventRef) => ({ eventId: event.id, eventName: event.eventName, clientName: event.clientName });
const decisionHref = (eventId: string, part: string) => `/dashboard/events/${eventId}/briefing?part=${part}`;

function revisionRequestItem(request: PmcmInboxClientDecisions['revisionRequests'][number], event: EventRef): PrismCommandInboxItem {
  const areas = request.areas.map((area) => REVISION_AREA_LABELS[area]).join(', ');
  const parts = [areas ? `Areas: ${areas}.` : '', request.note ? `“${request.note}”` : ''].filter(Boolean);
  return {
    id: `proposal-revision:${event.id}`, kind: 'approval', severity: 'attention', status: 'revision_requested',
    label: 'Client asked for proposal changes',
    description: parts.length ? parts.join(' ') : `${event.clientName} asked for changes to the proposal.`,
    createdAt: toIso(request.requestedAt),
    href: decisionHref(event.id, 'proposal'),
    ...decisionEventFields(event),
  };
}

function proposalWaitingItem(proposal: PmcmInboxClientDecisions['proposalsAwaitingClient'][number], event: EventRef, now: Date): PrismCommandInboxItem {
  return {
    id: `proposal-waiting:${event.id}`, kind: 'approval', severity: 'attention', status: 'awaiting_client',
    label: 'Proposal waiting on the client',
    description: `Version ${proposal.versionNumber} sent ${wholeDaysSince(proposal.issuedAt, now)} days ago with no answer. Send a follow-up.`,
    createdAt: toIso(proposal.issuedAt),
    href: decisionHref(event.id, 'follow-ups'),
    ...decisionEventFields(event),
  };
}

function addendumWaitingItem(addendum: PmcmInboxClientDecisions['unsignedAddenda'][number], event: EventRef, now: Date): PrismCommandInboxItem {
  return {
    id: `addendum-waiting:${addendum.addendumId}`, kind: 'addendum', severity: 'attention', status: 'awaiting_client',
    label: 'Addendum waiting for the client to sign',
    description: `Addendum ${addendum.versionNumber} (${addendum.title}) sent ${wholeDaysSince(addendum.sentAt, now)} days ago. Send a follow-up.`,
    createdAt: toIso(addendum.sentAt),
    href: decisionHref(event.id, 'follow-ups'),
    ...decisionEventFields(event),
  };
}

function itemsForKnownEvents<T extends { eventId: string }>(records: T[], eventsById: Map<string, EventRef>, build: (record: T, event: EventRef) => PrismCommandInboxItem) {
  return records.flatMap((record) => {
    const event = eventsById.get(record.eventId);
    return event ? [build(record, event)] : [];
  });
}

function collectClientDecisionInboxItems(decisions: PmcmInboxClientDecisions | undefined, eventsById: Map<string, EventRef>, now: Date) {
  if (!decisions) return [];
  return [
    ...itemsForKnownEvents(decisions.revisionRequests, eventsById, revisionRequestItem),
    ...itemsForKnownEvents(decisions.proposalsAwaitingClient, eventsById, (proposal, event) => proposalWaitingItem(proposal, event, now)),
    ...itemsForKnownEvents(decisions.unsignedAddenda, eventsById, (addendum, event) => addendumWaitingItem(addendum, event, now)),
  ];
}

function collectInquiryInboxItems(inquiries: PmcmInboxInquiry[], now: Date) {
  const items: PrismCommandInboxItem[] = [];
  for (const inquiry of inquiries) {
    items.push(...inquiryInboxItems(inquiry, now));
  }
  return items;
}

function newInquiryInboxItem(inquiry: PmcmInboxInquiry, now: Date): PrismCommandInboxItem {
  const replyBy = stageTargetDueAt('inquiry_reply', inquiry.createdAt);
  const late = replyBy < now;
  return {
    id: `inquiry:${inquiry.id}`,
    kind: 'inquiry',
    severity: late ? 'warning' : 'attention',
    label: 'Review new inquiry',
    description: `${inquiry.clientName} submitted ${inquiry.eventName}.${late ? ' Past the 24-hour reply target.' : ''}`,
    status: inquiry.status,
    clientName: inquiry.clientName,
    dueAt: toIso(replyBy),
    createdAt: toIso(inquiry.createdAt),
    href: '/dashboard/inquiries',
  };
}

function inquiryInboxItems(inquiry: PmcmInboxInquiry, now: Date): PrismCommandInboxItem[] {
  const items: PrismCommandInboxItem[] = [];
  if (inquiry.status === 'new') items.push(newInquiryInboxItem(inquiry, now));

  if (inquiry.status === 'accepted' && !inquiry.conformeSignedAt) {
    items.push({
      id: `conforme:${inquiry.id}`,
      kind: 'conforme',
      severity: 'warning',
      label: 'Signed conforme pending',
      description: `${inquiry.clientName} is accepted but has no signed conforme yet.`,
      status: 'awaiting_conforme',
      clientName: inquiry.clientName,
      dueAt: toIso(inquiry.portalInvitationExpiresAt),
      createdAt: toIso(inquiry.acceptedAt ?? inquiry.createdAt),
      href: '/dashboard/inquiries',
    });
  }

  return items;
}

function collectEventFloorplanInboxItems(events: EventRef[]) {
  const items: PrismCommandInboxItem[] = [];
  for (const event of events) {
    const item = eventFloorplanInboxItem(event);
    if (item) items.push(item);
  }
  return items;
}

function eventFloorplanInboxItem(event: EventRef): PrismCommandInboxItem | null {
  if (event.floorPlanStatus === 'approved' || ['completed', 'closed', 'cancelled'].includes(event.status)) return null;
  return {
    id: `floorplan:event:${event.id}`,
    kind: 'floorplan',
    severity: event.floorPlanStatus === 'in_review' ? 'attention' : 'info',
    label: event.floorPlanStatus === 'in_review' ? 'Official floorplan in client review' : 'Prepare official floorplan',
    description: `${event.eventName} floorplan is ${event.floorPlanStatus.replaceAll('_', ' ')}.`,
    status: event.floorPlanStatus,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    href: `/dashboard/events/${event.id}/floorplans`,
  };
}

function collectBillingInboxItems(payments: PmcmInboxPaymentMilestone[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const payment of payments) {
    const item = billingInboxItem(payment, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function billingInboxItem(
  payment: PmcmInboxPaymentMilestone,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(payment.eventId);
  if (!event || payment.status === 'paid') return null;
  const overdue = isPast(payment.dueDate);
  const left = typeof payment.remainingBalance === 'number' ? ` · ${peso(payment.remainingBalance)} left` : '';
  return {
    id: `billing:${payment.id}`,
    kind: 'billing',
    severity: overdue ? 'critical' : 'warning',
    label: overdue ? 'Client payment overdue' : 'Client payment due soon',
    description: `${payment.label} for ${event.eventName}${left} · due ${shortDate(payment.dueDate)}.`,
    status: payment.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    dueAt: toIso(payment.dueDate),
    href: `/dashboard/events/${event.id}/billing`,
  };
}

export type PmcmInboxUnsentStatement = { id: string; eventId: string; number: string; totalAmount: number; generatedAt: Date };

export type PmcmInboxFinance = {
  receiptsToVerify: PmcmInboxReceiptToVerify[];
  disputes: PmcmInboxBillingDispute[];
  corrections: PmcmInboxBillingCorrection[];
  supplierPayouts: PmcmInboxSupplierPayout[];
  unsentStatements?: PmcmInboxUnsentStatement[];
};

function eventFields(eventId: string | null, eventsById: Map<string, EventRef>) {
  const event = eventId ? eventsById.get(eventId) : undefined;
  return { eventId: event?.id, eventName: event?.eventName, clientName: event?.clientName };
}

function receiptInboxItem(receipt: PmcmInboxReceiptToVerify, eventsById: Map<string, EventRef>): PrismCommandInboxItem {
  const fields = eventFields(receipt.eventId, eventsById);
  const fromClient = receipt.source === 'client';
  const reference = receipt.referenceNumber ? ` ref ${receipt.referenceNumber}` : '';
  return {
    id: `receipt:${receipt.id}`,
    kind: 'billing',
    severity: 'attention',
    label: fromClient ? 'Check a payment the client reported' : 'Verify a payment received',
    description: `${peso(receipt.amount)} by ${receipt.method}${reference}${fields.eventName ? ` for ${fields.eventName}` : ''}${receipt.evidenceObjectId ? ', proof attached' : ''}.`,
    status: 'recorded',
    ...fields,
    createdAt: toIso(receipt.receivedDate),
    href: `/dashboard/finance/receipts?receipt=${encodeURIComponent(receipt.id)}`,
  };
}

function collectFinanceInboxItems(finance: PmcmInboxFinance | undefined, eventsById: Map<string, EventRef>): PrismCommandInboxItem[] {
  if (!finance) return [];
  const disputes = finance.disputes.map((dispute): PrismCommandInboxItem => ({
    id: `billing-dispute:${dispute.id}`, kind: 'billing', severity: 'warning', label: 'Answer a billing dispute',
    description: `The client questions ${peso(dispute.amount)}${eventsById.get(dispute.eventId) ? ` on ${eventsById.get(dispute.eventId)!.eventName}` : ''}.`,
    status: 'open', ...eventFields(dispute.eventId, eventsById), createdAt: toIso(dispute.createdAt), href: `/dashboard/events/${dispute.eventId}/billing`,
  }));
  const corrections = finance.corrections.map((correction): PrismCommandInboxItem => ({
    id: `billing-correction:${correction.id}`, kind: 'billing', severity: 'attention', label: 'Review a billing correction',
    description: correction.reason, status: 'pending', ...eventFields(correction.eventId, eventsById), createdAt: toIso(correction.createdAt),
    href: `/dashboard/events/${correction.eventId}/billing`,
  }));
  const payouts = finance.supplierPayouts.map((payout): PrismCommandInboxItem => ({
    id: `supplier-payout:${payout.id}`, kind: 'supplier', severity: 'critical', label: 'Supplier payment overdue',
    description: `${payout.supplier.name}: ${payout.label}, ${peso(payout.amount)}${payout.dueDate ? `, due ${shortDate(payout.dueDate)}` : ''}.`,
    status: 'overdue', ...eventFields(payout.eventId, eventsById), dueAt: toIso(payout.dueDate), href: `/dashboard/events/${payout.eventId}/suppliers`,
  }));
  const unsent = (finance.unsentStatements ?? []).map((statement): PrismCommandInboxItem => ({
    id: `send-statement:${statement.id}`, kind: 'billing', severity: 'warning', label: `Send statement ${statement.number}`,
    description: `${peso(statement.totalAmount)}${eventsById.get(statement.eventId) ? ` for ${eventsById.get(statement.eventId)!.eventName}` : ''}. The client cannot see it or pay against it until it is sent.`,
    status: 'not_sent', ...eventFields(statement.eventId, eventsById), createdAt: toIso(statement.generatedAt), href: `/dashboard/events/${statement.eventId}/billing`,
  }));
  return [...unsent, ...finance.receiptsToVerify.map((receipt) => receiptInboxItem(receipt, eventsById)), ...disputes, ...corrections, ...payouts];
}

function collectSupplierInboxItems(requests: PmcmInboxQuoteRequest[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const request of requests) {
    const item = supplierInboxItem(request, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function supplierInboxItem(
  request: PmcmInboxQuoteRequest,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(request.eventId);
  if (!event || CLOSED_QUOTE_REQUEST_STATUSES.includes(request.status)) return null;
  return {
    id: `supplier:${request.id}`,
    kind: 'supplier',
    severity: isPast(request.dueDate) ? 'critical' : 'attention',
    label: 'Supplier quote request open',
    description: `${request.supplierName} quote request for ${event.eventName} is ${request.status.replaceAll('_', ' ')}.`,
    status: request.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    dueAt: toIso(request.dueDate),
    href: `/dashboard/events/${event.id}/suppliers`,
  };
}

function collectCoordinatorInboxItems(assignments: PmcmInboxCoordinatorAssignment[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const assignment of assignments) {
    const item = coordinatorInboxItem(assignment, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function coordinatorInboxItem(
  assignment: PmcmInboxCoordinatorAssignment,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(assignment.eventId);
  if (!event || SETTLED_COORDINATOR_STATUSES.includes(assignment.status)) return null;
  return {
    id: `coordinator:${assignment.id}`,
    kind: 'coordinator',
    severity: assignment.status === 'replacement_requested' ? 'critical' : 'warning',
    label: ['declined', 'withdrawn', 'replacement_requested'].includes(assignment.status) ? 'Coordinator coverage needs review' : 'Coordinator assignment needs confirmation',
    description: `${assignment.coordinatorName} is ${assignment.status.replaceAll('_', ' ')} for ${event.eventName}.`,
    status: assignment.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    createdAt: toIso(assignment.createdAt),
    href: `/dashboard/events/${event.id}/coordinators`,
  };
}

function collectFloorplanDraftInboxItems(drafts: PmcmInboxFloorPlanDraft[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const draft of drafts) {
    const item = floorplanDraftInboxItem(draft, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function floorplanDraftInboxItem(
  draft: PmcmInboxFloorPlanDraft,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(draft.eventId);
  if (!event || !FLOORPLAN_DRAFT_ACTION_STATUSES.includes(draft.status)) return null;
  return {
    id: `floorplan:draft:${draft.id}`,
    kind: 'floorplan',
    severity: 'attention',
    label: 'Floorplan draft waiting for PMCM review',
    description: `${draft.name} is ${draft.status.replaceAll('_', ' ')}.`,
    status: draft.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    createdAt: toIso(draft.updatedAt),
    href: `/dashboard/events/${event.id}/floorplans`,
  };
}

function collectClosureInboxItems(documents: PmcmInboxPostEventDocument[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const document of documents) {
    const item = closureInboxItem(document, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function closureInboxItem(
  document: PmcmInboxPostEventDocument,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(document.eventId);
  if (!event || event.status !== 'completed' || ['submitted', 'complete'].includes(document.status)) return null;
  return {
    id: `closure:${document.id}`,
    kind: 'closure',
    severity: 'warning',
    label: 'Closeout document pending',
    description: `${document.title} for ${event.eventName} is ${document.status.replaceAll('_', ' ')}.`,
    status: document.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    href: `/dashboard/events/${event.id}/closure`,
  };
}

function collectFileReviewInboxItems(files: PmcmInboxFileReview[], eventsById: Map<string, EventRef>) {
  return files.flatMap((file) => {
    const item = fileReviewInboxItem(file, eventsById);
    return item ? [item] : [];
  });
}

const FILE_SENDER: Record<string, string> = { client: 'client', supplier: 'supplier', coordinator: 'coordinator' };

function fileReviewInboxItem(file: PmcmInboxFileReview, eventsById: Map<string, EventRef>): PrismCommandInboxItem | null {
  const event = eventsById.get(file.eventId);
  if (!event) return null;
  return {
    id: `file-review:${file.id}`,
    kind: 'document',
    severity: 'attention',
    label: `Review ${FILE_SENDER[file.uploadedByRole ?? ''] ?? 'sent'} file`,
    description: `${file.fileName} for ${file.requirementLabel ?? file.type.replaceAll('_', ' ')} on ${event.eventName}.`,
    status: 'submitted',
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    createdAt: toIso(file.uploadedAt),
    href: `/dashboard/events/${event.id}/files`,
  };
}

function collectLiveOpsTaskInboxItems(tasks: PmcmInboxEventDayTask[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const task of tasks) {
    const item = liveOpsTaskInboxItem(task, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function liveOpsTaskInboxItem(
  task: PmcmInboxEventDayTask,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(task.eventId);
  if (!event || CLOSED_LIVE_OPS_STATUSES.includes(task.status)) return null;
  const dueAt = task.slaDueAt ?? task.dueAt;
  const overdue = task.slaStatus === 'overdue' || isPast(dueAt);
  if (!overdue && task.status !== 'blocked') return null;
  const state = overdue ? OVERDUE_LIVE_OPS_TASK_STATE : BLOCKED_LIVE_OPS_TASK_STATE;
  const owner = task.ownerName ? `${task.assignedRole} (${task.ownerName})` : task.assignedRole;
  const blocker = task.status === 'blocked' && task.blockedReason ? ` Blocker: ${task.blockedReason}` : '';
  return {
    id: `live-ops:task:${task.id}`,
    kind: 'live_ops',
    severity: state.severity,
    label: state.label,
    description: `${task.title} for ${event.eventName} is ${state.status}. Owner: ${owner}.${blocker}`,
    status: state.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    dueAt: toIso(dueAt),
    href: `/dashboard/events/${event.id}/live-ops#event-day-task-${encodeURIComponent(task.id)}`,
  };
}

const OVERDUE_LIVE_OPS_TASK_STATE = { severity: 'critical', label: 'Onsite task overdue', status: 'overdue' } as const;
const BLOCKED_LIVE_OPS_TASK_STATE = { severity: 'warning', label: 'Onsite task blocked', status: 'blocked' } as const;

function collectLiveOpsIssueInboxItems(issues: PmcmInboxUrgentIssue[], eventsById: Map<string, EventRef>) {
  const items: PrismCommandInboxItem[] = [];
  for (const issue of issues) {
    const item = liveOpsIssueInboxItem(issue, eventsById);
    if (item) items.push(item);
  }
  return items;
}

function liveOpsIssueInboxItem(
  issue: PmcmInboxUrgentIssue,
  eventsById: Map<string, EventRef>,
): PrismCommandInboxItem | null {
  const event = eventsById.get(issue.eventId);
  if (!event || CLOSED_LIVE_OPS_STATUSES.includes(issue.status)) return null;
  const overdue = issue.slaStatus === 'overdue' || isPast(issue.slaDueAt);
  let severity: PrismCommandInboxSeverity = 'attention';
  if (issue.severity === 'critical' || overdue) severity = 'critical';
  else if (issue.severity === 'high') severity = 'warning';
  return {
    id: `live-ops:issue:${issue.id}`,
    kind: 'live_ops',
    severity,
    label: overdue ? 'Urgent issue past SLA' : 'Urgent issue open',
    description: `${issue.title} (${issue.severity}) for ${event.eventName} is ${issue.status.replaceAll('_', ' ')}.`,
    status: issue.status,
    eventId: event.id,
    eventName: event.eventName,
    clientName: event.clientName,
    dueAt: toIso(issue.slaDueAt),
    createdAt: toIso(issue.createdAt),
    href: `/dashboard/events/${event.id}/live-ops`,
  };
}
