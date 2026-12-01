import { ForbiddenException, Inject, Injectable, InternalServerErrorException, NotFoundException, Optional } from '@nestjs/common';
import type {
  OpsAuditLog,
  OpsBillingDispute,
  OpsAdditionalBilling,
  OpsBillingCorrection,
  OpsBillingSource,
  OpsBillingStatement,
  OpsBriefing,
  OpsComplianceCheck,
  OpsComplianceRule,
  OpsCoordinator,
  OpsCoordinatorAssignment,
  OpsDocument,
  OpsEvent,
  OpsEventInsight,
  OpsFloorPlanDraft,
  OpsInquiry,
  OpsNotificationLog,
  OpsOcularVisitRequest,
  OpsPaymentMilestone,
  OpsPaymentRecord,
  OpsPostEventDocument,
  OpsRegistrationPlatform,
  OpsSupplierQuote,
  OpsSupplierQuoteRequest,
  OpsUser,
} from '@prisma/client';
import {
  CLOSURE_READINESS_READER,
  EVENT_CLIENT_FLOORPLAN_ACCESS_READER,
  type ClosureReadinessReader,
  type EventClientFloorplanAccessReader,
} from '@prism/contexts/event-lifecycle';
import { FLOORPLAN_READER, type FloorplanReader } from '@prism/contexts/floorplan';
import { isClientVisibleFloorPlanDraft } from '@prism/contexts/floorplan/event-drafts';
import { mapClientBillingStatement, resolveQuoteRequestStatus } from '@prism/contexts/commercial';
import { OpsUserRole, SupplierQuoteRequestStatus, isOpsConstantValue } from '@prism/kernel/event-core';
import { derivePrismLifecycleStage, supplierFacingAssignmentStatus } from '@prism/types';
import type {
  PrismClientEventTimeline,
  PrismClientSharedFloorplanEntry,
  PrismClientTimelineMilestoneKey,
  PrismClientTimelineMilestoneStatus,
  PrismClientOcularVisit,
  PrismOcularVisitStatus,
  PrismPmcmEventAttentionList,
  PrismPmcmOcularVisit,
  PrismPmcmSupplierReadinessBoard,
} from '@prism/types';
import { EventAccessPolicyService, type ResolvedEventOpsActor } from '@prism/kernel/access-control';
import {
  GUEST_READER,
  REGISTRATION_PLATFORM_READER,
  type GuestReader,
  type RegistrationPlatformReader,
  STAFFING_READER,
  type StaffingReader,
} from '@prism/contexts/operations';
import { EventReadModelQueries, MAX_EVENT_FLOORPLAN_DRAFTS, MAX_PMCM_COMMAND_INBOX_PAGE_SIZE } from '../queries/event-read-models.queries';
import { buildStageChecklist } from './event-read-models.stage-checklist';
import { manilaDateKeyOf } from '../mappers/pmcm-overview.mappers';
import {
  buildDefenseActions,
  defenseSummary,
  overallDefenseStatus,
} from './event-read-models.defense';
import {
  CLIENT_CHANGE_DECISION_REVIEW_DAYS,
  collectClientActionItems,
  collectPmcmCommandInboxItems,
  countByPriority,
  countBySeverity,
  emptyInboxPayload,
  groupInboxItemsByEvent,
} from './event-read-models.inbox';

/** Rows per Inbox source read for the Events cards: enough that every active event's urgent items are included. */
const PMCM_EVENT_ATTENTION_SCAN = 100;
import {
  buildPmcmSupplierReadinessItem,
  buildSupplierReadinessItem,
  createSupplierReadinessClock,
  sortSupplierReadinessItems,
  supplierFacingEventRef,
  type SupplierReadinessClock,
} from './event-read-models.supplier-readiness';

type EventWithDrafts = OpsEvent & { floorPlanDrafts?: OpsFloorPlanDraft[]; briefings?: Array<{ venue: string }> };

type ClientEventTimelineSource = Pick<
  OpsEvent,
  'id' | 'eventDate' | 'status' | 'archived' | 'proposalClientStatus' | 'proposalReviewedAt'
> & {
  inquiry: Pick<OpsInquiry, 'conformeSignedAt'> | null;
  floorPlanDrafts: Array<Pick<OpsFloorPlanDraft, 'approvedAt'>>;
  paymentMilestones: Array<Pick<OpsPaymentMilestone, 'dueDate' | 'status' | 'remainingBalance'>>;
  confirmedSupplierCount: number;
};

const CLIENT_TIMELINE_KEYS = [
  'conforme_signed',
  'proposal_accepted',
  'floor_plan_approved',
  'balance_payment_due',
  'event_date',
] as const satisfies readonly PrismClientTimelineMilestoneKey[];

function toClientTimelineDate(value: Date | null | undefined): string | null {
  return value?.toISOString().slice(0, 10) ?? null;
}

function mapClientEventTimeline(source: ClientEventTimelineSource): PrismClientEventTimeline {
  const balanceMilestone = source.paymentMilestones[0];
  const terminalEvent = source.status === 'completed' || source.archived;
  const milestoneDates = [
    source.inquiry?.conformeSignedAt ?? null,
    source.proposalClientStatus === 'approved' ? source.proposalReviewedAt : null,
    source.floorPlanDrafts[0]?.approvedAt ?? null,
    balanceMilestone?.dueDate ?? null,
    source.eventDate,
  ];
  const completed = [
    source.inquiry?.conformeSignedAt != null,
    source.proposalClientStatus === 'approved',
    source.floorPlanDrafts.length > 0,
    balanceMilestone?.status === 'paid' || balanceMilestone?.remainingBalance === 0,
    source.status === 'completed' || source.archived,
  ];

  let currentAssigned = false;
  const milestones = CLIENT_TIMELINE_KEYS.map((key, index) => {
    const isComplete = completed[index] ?? false;
    let status: PrismClientTimelineMilestoneStatus;
    if (isComplete) {
      status = 'completed';
    } else if (terminalEvent || currentAssigned) {
      status = 'pending';
    } else {
      status = 'current';
      currentAssigned = true;
    }

    return {
      key,
      date: toClientTimelineDate(milestoneDates[index]),
      status,
    };
  }) as PrismClientEventTimeline['milestones'];

  return { eventId: source.id, milestones, confirmedSupplierCount: source.confirmedSupplierCount };
}

type ClientOcularVisitRecord = Pick<
  OpsOcularVisitRequest,
  'eventId' | 'status' | 'clientNote' | 'scheduleNote' | 'requestedAt' | 'scheduledAt'
>;

function ocularVisitStatus(status: string): PrismOcularVisitStatus {
  if (status === 'requested' || status === 'scheduled' || status === 'completed' || status === 'waived') {
    return status;
  }
  throw new InternalServerErrorException('Stored ocular visit status is invalid');
}

function mapClientOcularVisit(request: ClientOcularVisitRecord): PrismClientOcularVisit {
  return {
    eventId: request.eventId,
    status: ocularVisitStatus(request.status),
    clientNote: request.clientNote,
    scheduleNote: request.scheduleNote,
    requestedAt: request.requestedAt?.toISOString() ?? null,
    scheduledAt: request.scheduledAt?.toISOString() ?? null,
  };
}

function mapPmcmOcularVisit(request: OpsOcularVisitRequest): PrismPmcmOcularVisit {
  return {
    ...mapClientOcularVisit(request),
    completedAt: request.completedAt?.toISOString() ?? null,
    waiverReason: request.waiverReason,
    waivedAt: request.waivedAt?.toISOString() ?? null,
    waivedBy: request.waivedBy,
  };
}

/**
 * Every compliance run re-evaluates the same rules and keeps its own check rows, so the workspace shows
 * the newest result for each rule. Input order (newest first) is kept for the rows that survive.
 */
function latestCheckPerRule<T extends { id: string; conditionKey: string; ruleId: string | null; createdAt: Date }>(checks: T[]): T[] {
  const newestByRule = new Map<string, T>();
  for (const check of checks) {
    const key = check.conditionKey || check.ruleId || check.id;
    const current = newestByRule.get(key);
    if (!current || check.createdAt.getTime() > current.createdAt.getTime()) newestByRule.set(key, check);
  }
  const survivors = new Set(newestByRule.values());
  return checks.filter((check) => survivors.has(check));
}

export type EventListMappers = {
  mapEvent: (event: EventWithDrafts) => unknown;
};

export type BillingReadModelMappers = {
  mapEvent: (event: EventWithDrafts) => unknown;
  mapBillingSource: (source: OpsBillingSource) => unknown;
  mapBillingStatement: (statement: OpsBillingStatement) => unknown;
  mapBillingCorrection: (correction: OpsBillingCorrection) => unknown;
  mapBillingDispute: (dispute: OpsBillingDispute) => unknown;
  mapAdditionalBilling: (billing: OpsAdditionalBilling) => unknown;
  mapPaymentMilestone: (payment: OpsPaymentMilestone, history: OpsPaymentRecord[]) => unknown;
  mapPaymentRecord: (record: OpsPaymentRecord) => unknown;
};

export type ClientWorkspaceMappers = {
  mapEvent: (event: EventWithDrafts) => unknown;
  mapDocument: (document: OpsDocument) => unknown;
  mapBriefing: (briefing: OpsBriefing) => unknown;
  mapBillingStatement: (statement: OpsBillingStatement) => unknown;
  mapClientBillingDispute: (dispute: OpsBillingDispute) => unknown;
  mapPaymentMilestone: (payment: OpsPaymentMilestone, history: OpsPaymentRecord[]) => unknown;
  mapFloorPlanDraft: (draft: OpsFloorPlanDraft) => unknown;
  mapAuditLog: (log: OpsAuditLog) => unknown;
  mapNotificationLog: (log: OpsNotificationLog) => unknown;
};

export type SupplierWorkspaceMappers = {
  mapSupplierQuoteRequest: (request: OpsSupplierQuoteRequest) => unknown;
  mapSupplierQuoteForSupplier: (quote: OpsSupplierQuote) => unknown;
};

export type PmcmDashboardMappers = {
  coordinatorRoleRequirements: unknown[];
  mapUser: (user: OpsUser) => unknown;
  mapInquiry: (inquiry: OpsInquiry) => unknown;
  mapEvent: (event: EventWithDrafts) => unknown;
  mapDocument: (document: OpsDocument) => unknown;
  mapBriefing: (briefing: OpsBriefing) => unknown;
  mapSupplierQuoteRequest: (request: OpsSupplierQuoteRequest) => unknown;
  mapSupplierQuote: (quote: OpsSupplierQuote) => unknown;
  mapCoordinator: (coordinator: OpsCoordinator) => unknown;
  mapCoordinatorAssignment: (assignment: OpsCoordinatorAssignment) => unknown;
  mapComplianceRule: (rule: OpsComplianceRule) => unknown;
  mapComplianceCheck: (check: OpsComplianceCheck) => unknown;
  mapBillingSource: (source: OpsBillingSource) => unknown;
  mapBillingStatement: (statement: OpsBillingStatement) => unknown;
  mapPaymentMilestone: (payment: OpsPaymentMilestone, history: OpsPaymentRecord[]) => unknown;
  mapPaymentRecord: (record: OpsPaymentRecord) => unknown;
  mapPostEventDocument: (document: OpsPostEventDocument) => unknown;
  mapEventInsight: (insight: OpsEventInsight) => unknown;
  mapFloorPlanDraft: (draft: OpsFloorPlanDraft) => unknown;
  mapAuditLog: (log: OpsAuditLog) => unknown;
  mapNotificationLog: (log: OpsNotificationLog) => unknown;
  mapRegistrationPlatform: (platform: OpsRegistrationPlatform) => unknown;
};

@Injectable()
export class EventReadModelsService {
  async eventList(actor: ResolvedEventOpsActor, mappers: EventListMappers, cursor?: string) {
    const page = await this.visibleEventPageForActor(actor, cursor);
    return {
      items: page.items.map((event) => mappers.mapEvent(this.eventVisibleToActor(event, actor))),
      pagination: page.pagination,
    };
  }

  async eventDetail(actor: ResolvedEventOpsActor, eventId: string, mappers: EventListMappers) {
    const event = await this.queries.eventWithDrafts(eventId);
    if (!event) throw new NotFoundException('Event not found');
    await this.policy.requireCanReadEvent(actor, event, 'event detail');
    return mappers.mapEvent(this.eventVisibleToActor(event, actor));
  }

  private eventVisibleToActor(event: EventWithDrafts, actor: ResolvedEventOpsActor): EventWithDrafts {
    if (actor.role !== OpsUserRole.Client) return event;
    return { ...event, floorPlanDrafts: (event.floorPlanDrafts ?? []).filter(isClientVisibleFloorPlanDraft) };
  }

  async defenseReadiness(actor: ResolvedEventOpsActor, eventId: string) {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'defense readiness', eventId);
    if (!this.closureReadinessReader) throw new Error('Closure readiness reader is not configured');

    // One wave: every count and the close gates start together. A missing event is reported after the wave;
    // only counts are read, and nothing is returned before the event is confirmed to exist.
    const [
      [event, counts],
      closeGatesResult,
      coordinatorAssignmentsCount,
      pendingCoordinatorCount,
      guestCheckInsCount,
      pendingFeedbackCount,
    ] = await Promise.all([
      this.queries.defenseReadiness(eventId),
      this.closureReadinessReader.closeGates(eventId),
      this.staffingReader.countAssignmentsForEvent(eventId),
      this.staffingReader.countPendingAssignmentsForEvent(eventId),
      this.guestReader.countCheckInsForEvent(eventId),
      this.guestReader.countPendingFeedbackForEvent(eventId),
    ]);
    if (!event) throw new NotFoundException('Event not found');
    const gates = closeGatesResult as { ready: boolean; missingKeys: string[]; gates?: Array<{ key: string; label: string; passed: boolean; detail?: string }> };
    const closeGates = {
      ready: gates.ready,
      missingKeys: gates.missingKeys,
      missing: (gates.gates ?? []).filter((gate) => !gate.passed).map((gate) => gate.label),
    };
    const input = {
      eventName: event.eventName,
      archived: event.archived,
      briefingsCount: counts.briefings,
      floorPlanDraftsCount: counts.floorPlanDrafts,
      approvedFloorplan: counts.approvedFloorplan > 0,
      quoteRequestsCount: counts.quoteRequests,
      selectedSupplierCount: counts.selectedSupplierRequests,
      coordinatorAssignmentsCount,
      pendingCoordinatorCount,
      billingStatementsCount: counts.billingStatements,
      unpaidMilestoneCount: counts.unpaidPaymentMilestones,
      openTaskCount: counts.eventDayTasks,
      openIssueCount: counts.urgentIssues,
      guestCheckInsCount,
      pendingFeedbackCount,
      closeGates,
    };
    const nextActions = buildDefenseActions(input);
    const doneCount = nextActions.filter((action) => action.status === 'done').length;
    const stage = derivePrismLifecycleStage(event);
    const facts = await this.queries.stageChecklistFacts(eventId, event.inquiryId);
    const iso = (value: Date | null | undefined) => (value ? value.toISOString() : null);
    const proposalApprovedAt = event.proposalClientStatus === 'approved' ? iso(event.proposalReviewedAt) : null;
    const checklist = buildStageChecklist({
      stage,
      todayKey: manilaDateKeyOf(new Date()),
      briefingsCount: counts.briefings,
      ocularVisit: facts.ocularVisit ? { status: facts.ocularVisit.status, scheduledAt: iso(facts.ocularVisit.scheduledAt) } : null,
      quoteRequestsCount: counts.quoteRequests,
      openQuoteRequestsCount: facts.openQuoteRequests,
      quotesReceivedCount: facts.quotesReceived,
      selectedSupplierCount: counts.selectedSupplierRequests,
      issuedProposalCount: facts.issuedProposals,
      proposalClientStatus: event.proposalClientStatus ?? null,
      proposalApprovedAt,
      conforme: facts.conforme ? { status: facts.conforme.status, createdAt: facts.conforme.createdAt.toISOString(), completedAt: iso(facts.conforme.completedAt) } : null,
      invitation: facts.inquiry
        ? { status: facts.inquiry.portalInvitationStatus, sentAt: iso(facts.inquiry.portalInvitationSentAt), openedAt: iso(facts.inquiry.portalInvitationOpenedAt) }
        : null,
      lastConformeReminderAt: iso(facts.inquiry?.lastConformeReminderAt),
      billingStatementsCount: counts.billingStatements,
      nextUnpaidMilestone: facts.nextUnpaidMilestone
        ? { label: facts.nextUnpaidMilestone.label, remainingBalance: facts.nextUnpaidMilestone.remainingBalance, dueDate: facts.nextUnpaidMilestone.dueDate.toISOString() }
        : null,
      coordinatorAssignmentsCount,
      pendingCoordinatorCount,
      approvedFloorplan: counts.approvedFloorplan > 0,
      floorPlanDraftsCount: counts.floorPlanDrafts,
      runSheetSegmentsCount: facts.runSheetSegments,
      guestRosterCount: facts.guestRoster,
      openTaskCount: counts.eventDayTasks,
      openIssueCount: counts.urgentIssues,
      guestCheckInsCount,
      closeGates: gates.gates ?? [],
    });

    return {
      eventId,
      eventName: event.eventName,
      checklist,
      track: {
        acceptedAt: event.createdAt.toISOString(),
        proposalApprovedAt,
        conformeSignedAt: facts.conforme?.status === 'completed' ? iso(facts.conforme.completedAt) : null,
        endedAt: iso(event.actualEndedAt),
      },
      overallStatus: overallDefenseStatus(nextActions),
      lifecycleStage: stage,
      score: Math.round((doneCount / nextActions.length) * 100),
      summary: defenseSummary(input),
      nextActions,
      liveAiBlocked: true,
      deferredScope: [
        'Live AI calls',
        'QR scanning',
        'Production notification adapters',
        'External auth',
        'Canva integration',
      ],
      generatedAt: new Date().toISOString(),
    };
  }

  constructor(
    private readonly queries: EventReadModelQueries,
    private readonly policy: EventAccessPolicyService,
    @Inject(GUEST_READER) private readonly guestReader: GuestReader,
    @Inject(STAFFING_READER) private readonly staffingReader: StaffingReader,
    @Inject(FLOORPLAN_READER) private readonly floorplanReader: FloorplanReader,
    @Inject(EVENT_CLIENT_FLOORPLAN_ACCESS_READER)
    private readonly eventClientFloorplanAccessReader: EventClientFloorplanAccessReader,
    @Optional() @Inject(CLOSURE_READINESS_READER) private readonly closureReadinessReader?: ClosureReadinessReader,
    @Optional() @Inject(REGISTRATION_PLATFORM_READER) private readonly registrationPlatformReader?: RegistrationPlatformReader,
  ) {}

  async billing(actor: ResolvedEventOpsActor, mappers: BillingReadModelMappers) {
    await this.policy.requireActorRole(
      actor,
      [OpsUserRole.PmcmAdmin, OpsUserRole.System, OpsUserRole.Client],
      'billing',
    );

    const visibleEvents = await this.visibleEventsForActor(actor);
    const eventIds = visibleEvents.map((event) => event.id);

    if (eventIds.length === 0) {
      return {
        events: [],
        billingSources: [],
        billingStatements: [],
        paymentMilestones: [],
        paymentRecords: [],
        billingCorrections: [],
        billingDisputes: [],
        additionalBillings: [],
      };
    }

    const includeInternalCosts = this.policy.canViewInternalCosts(actor);
    const isClient = actor.role === OpsUserRole.Client;
    const [[billingSources, billingStatements, paymentMilestones, allPaymentRecords], adjustments] = await Promise.all([
      this.queries.billingForEvents(eventIds, includeInternalCosts, isClient),
      includeInternalCosts ? this.queries.billingAdjustmentsForEvents(eventIds) : Promise.resolve([[], [], []] as const),
    ]);
    const [billingCorrections, billingDisputes, additionalBillings] = adjustments;
    // Payments recorded against a milestone the client cannot see yet stay hidden with it.
    const visibleMilestoneIds = new Set(paymentMilestones.map((payment) => payment.id));
    const paymentRecords = isClient ? allPaymentRecords.filter((record) => visibleMilestoneIds.has(record.milestoneId)) : allPaymentRecords;

    return {
      events: visibleEvents.map((event) => mappers.mapEvent(event)),
      // PMCM-only: corrections, disputes (with reasons and resolver notes), and additional billing stay internal.
      billingCorrections: billingCorrections.map((row) => mappers.mapBillingCorrection(row)),
      billingDisputes: billingDisputes.map((row) => mappers.mapBillingDispute(row)),
      additionalBillings: additionalBillings.map((row) => mappers.mapAdditionalBilling(row)),
      billingSources: billingSources.map((source) => mappers.mapBillingSource(source)),
      billingStatements: billingStatements.map((statement) => actor.role === OpsUserRole.Client ? mapClientBillingStatement(statement) : mappers.mapBillingStatement(statement)),
      paymentMilestones: paymentMilestones.map((payment) =>
        mappers.mapPaymentMilestone(
          payment,
          paymentRecords.filter((record) => record.milestoneId === payment.id),
        ),
      ),
      paymentRecords: paymentRecords.map((record) => mappers.mapPaymentRecord(record)),
    };
  }

  async clientWorkspace(actor: ResolvedEventOpsActor, mappers: ClientWorkspaceMappers, cursor?: string) {
    await this.policy.requireActorRole(actor, [OpsUserRole.Client], 'client workspace');

    const eventPage = await this.visibleEventPageForActor(actor, cursor);
    const visibleEvents = eventPage.items;
    const eventIds = visibleEvents.map((event) => event.id);
    // Archived history is read-only and listed once, on the first page.
    const archivedEvents = cursor
      ? []
      : this.policy.filterEventsForActor(actor, await this.queries.archivedClientEvents(actor)).map((event) => mappers.mapEvent(event));

    if (eventIds.length === 0) {
      return {
        users: [],
        inquiries: [],
        events: [],
        archivedEvents,
        documents: [],
        briefings: [],
        supplierQuotes: [],
        coordinatorAssignments: [],
        complianceChecks: [],
        billingStatements: [],
        billingDisputes: [],
        paymentMilestones: [],
        postEventDocuments: [],
        floorPlanDrafts: [],
        auditLogs: [],
        notificationLogs: [],
        clientEventTimelines: [],
        ocularVisits: [],
        pagination: eventPage.pagination,
      };
    }

    const [
      [documents, briefings, floorPlanDrafts, billingStatements, paymentMilestones, allPaymentRecords, auditLogs, ocularVisits, billingDisputes],
      timelineSources,
      notificationLogs,
      pmcmContacts,
    ] = await Promise.all([
      this.queries.clientWorkspaceForEvents(eventIds),
      this.queries.clientEventTimelineForEvents(eventIds),
      this.queries.clientNotificationsForEvents(eventIds),
      this.queries.clientPmcmContactsForEvents(eventIds),
    ]);
    const visibleMilestoneIds = new Set(paymentMilestones.map((payment) => payment.id));
    const paymentRecords = allPaymentRecords.filter((record) => visibleMilestoneIds.has(record.milestoneId));
    const timelineSourceByEventId = new Map(timelineSources.map((source) => [source.id, source]));
    const clientEventTimelines = visibleEvents.map((event) =>
      mapClientEventTimeline(
        timelineSourceByEventId.get(event.id) ?? {
          id: event.id,
          eventDate: event.eventDate,
          status: event.status,
          archived: event.archived,
          proposalClientStatus: event.proposalClientStatus,
          proposalReviewedAt: event.proposalReviewedAt,
          inquiry: null,
          floorPlanDrafts: [],
          paymentMilestones: [],
          confirmedSupplierCount: 0,
        },
      ),
    );

    return {
      users: [],
      inquiries: [],
      events: visibleEvents.map((event) => mappers.mapEvent(this.eventVisibleToActor(event, actor))),
      archivedEvents,
      clientEventTimelines,
      documents: (await this.queries.clientReadableDocuments(actor, documents)).map((document) => mappers.mapDocument(document)),
      briefings: briefings.map((briefing) => mappers.mapBriefing(briefing)),
      supplierQuotes: [],
      coordinatorAssignments: [],
      pmcmContacts: pmcmContacts.map((contact) => ({ eventId: contact.eventId, coordinatorName: contact.coordinatorName })),
      complianceChecks: [],
      billingStatements: billingStatements.map(mapClientBillingStatement),
      billingDisputes: billingDisputes.map((dispute) => mappers.mapClientBillingDispute(dispute)),
      paymentMilestones: paymentMilestones.map((payment) =>
        mappers.mapPaymentMilestone(
          payment,
          paymentRecords.filter((record) => record.milestoneId === payment.id),
        ),
      ),
      postEventDocuments: [],
      floorPlanDrafts: floorPlanDrafts.filter(isClientVisibleFloorPlanDraft).map((draft) => mappers.mapFloorPlanDraft(draft)),
      auditLogs: auditLogs.map((log) => mappers.mapAuditLog(log)),
      notificationLogs: notificationLogs.map(mappers.mapNotificationLog),
      ocularVisits: ocularVisits.map(mapClientOcularVisit),
      pagination: eventPage.pagination,
    };
  }

  async clientSharedFloorplans(actor: ResolvedEventOpsActor): Promise<PrismClientSharedFloorplanEntry[]> {
    await this.policy.requireActorRole(actor, [OpsUserRole.Client], 'client shared floorplans');
    if (!actor.id || !actor.verified) {
      await this.policy.recordForbiddenAccess(actor, 'client shared floorplans');
      throw new ForbiddenException('A verified Client session is required for shared floorplans');
    }

    const sharedEvents = await this.eventClientFloorplanAccessReader.listActiveSharedEvents(actor.id);
    if (sharedEvents.length === 0) return [];

    const sharedEventById = new Map(sharedEvents.map((event) => [event.eventId, event]));
    const entries = await this.floorplanReader.listClientSnapshotEntries(sharedEvents.map((event) => event.eventId));
    const entriesByEventId = new Map<string, typeof entries>();
    for (const entry of entries) {
      if (!sharedEventById.has(entry.eventId)) continue;
      const eventEntries = entriesByEventId.get(entry.eventId) ?? [];
      eventEntries.push(entry);
      entriesByEventId.set(entry.eventId, eventEntries);
    }

    return sharedEvents.flatMap((event) =>
      (entriesByEventId.get(event.eventId) ?? []).map((entry) => ({ ...event, ...entry })),
    );
  }

  async clientActionCenter(actor: ResolvedEventOpsActor) {
    await this.policy.requireActorRole(actor, [OpsUserRole.Client], 'client action center');

    const visibleEvents = await this.allVisibleEventsForActor(actor);
    if (visibleEvents.length === 0) return emptyInboxPayload();

    type ClientActionSources = Awaited<ReturnType<EventReadModelQueries['clientActionCenterForEvents']>>;
    const briefings: ClientActionSources[0] = [];
    const documents: ClientActionSources[1] = [];
    const floorPlanDrafts: ClientActionSources[2] = [];
    const billingStatements: ClientActionSources[3] = [];
    const paymentMilestones: ClientActionSources[4] = [];
    const paymentRecords: ClientActionSources[5] = [];
    const postEventDocuments: ClientActionSources[6] = [];
    const closeoutResponses: ClientActionSources[7] = [];
    const changeRequests: ClientActionSources[8] = [];
    const addenda: ClientActionSources[9] = [];
    const proposalVersions: ClientActionSources[10] = [];
    const scopeChanges: ClientActionSources[11] = [];
    const now = new Date();
    const changeDecisionsSince = new Date(now.getTime() - CLIENT_CHANGE_DECISION_REVIEW_DAYS * 24 * 60 * 60 * 1000);
    for (let offset = 0; offset < visibleEvents.length; offset += 100) {
      const eventBatch = visibleEvents.slice(offset, offset + 100);
      const [
        batchBriefings,
        batchDocuments,
        batchFloorPlanDrafts,
        batchBillingStatements,
        batchPaymentMilestones,
        batchPaymentRecords,
        batchPostEventDocuments,
        batchCloseoutResponses,
        batchChangeRequests,
        batchAddenda,
        batchProposalVersions,
        batchScopeChanges,
      ] =
      await this.queries.clientActionCenterForEvents(eventBatch.map((event) => event.id), changeDecisionsSince);
      briefings.push(...batchBriefings);
      documents.push(...await this.queries.clientReadableDocuments(actor, batchDocuments));
      floorPlanDrafts.push(...batchFloorPlanDrafts);
      billingStatements.push(...batchBillingStatements);
      paymentMilestones.push(...batchPaymentMilestones);
      paymentRecords.push(...batchPaymentRecords);
      postEventDocuments.push(...batchPostEventDocuments);
      closeoutResponses.push(...batchCloseoutResponses);
      changeRequests.push(...batchChangeRequests);
      addenda.push(...batchAddenda);
      proposalVersions.push(...batchProposalVersions);
      scopeChanges.push(...batchScopeChanges);
    }
    const conformesAwaitingSignature = await this.queries.clientConformesAwaitingSignature(visibleEvents.flatMap((event) => (event.inquiryId ? [event.inquiryId] : [])));
    const items = collectClientActionItems({
      visibleEvents,
      conformesAwaitingSignature,
      briefings,
      documents,
      floorPlanDrafts,
      billingStatements,
      paymentMilestones,
      paymentRecords,
      postEventDocuments,
      closeoutResponses,
      changeRequests,
      addenda,
      proposalVersions,
      scopeChanges,
      actorEmail: actor.email ?? null,
      now,
    });

    return {
      generatedAt: new Date().toISOString(),
      counts: countByPriority(items),
      items,
    };
  }

  async supplierWorkspace(actor: ResolvedEventOpsActor, mappers: SupplierWorkspaceMappers) {
    await this.policy.requireActorRole(actor, [OpsUserRole.Supplier], 'supplier workspace');
    const supplier = await this.resolveSupplierForActor(actor);
    const [requests, quotes] = await this.queries.supplierWorkspaceForSupplier(supplier.id);
    const supplierEventIds = Array.from(new Set([...requests, ...quotes].map((record) => record.eventId)));
    const events = await this.queries.supplierEvents(supplierEventIds);
    const visibleEvents = this.policy.filterEventsForActor(actor, events, { supplierEventIds });
    const visibleEventIds = new Set(visibleEvents.map((event) => event.id));
    const portalStatusById = new Map(visibleEvents.map((event) => [event.id, event.clientPortalStatus]));

    return {
      supplier: this.sanitizeSupplierForSupplier(supplier),
      quoteRequests: requests
        .filter((request) => visibleEventIds.has(request.eventId))
        .map((request) => mappers.mapSupplierQuoteRequest(this.withExpiredQuoteRequestStatus({ ...request, assignmentStatus: supplierFacingAssignmentStatus(request, portalStatusById.get(request.eventId)) }))),
      supplierQuotes: quotes
        .filter((quote) => visibleEventIds.has(quote.eventId))
        .map((quote) => mappers.mapSupplierQuoteForSupplier(quote)),
    };
  }

  async supplierReadinessBoard(actor: ResolvedEventOpsActor) {
    await this.policy.requireActorRole(actor, [OpsUserRole.Supplier], 'supplier readiness board');
    const supplier = await this.resolveSupplierForActor(actor);
    const requests = await this.queries.supplierReadinessRequests(supplier.id);
    const eventIds = Array.from(new Set(requests.map((request) => request.eventId)));
    const events = await this.queries.supplierEvents(eventIds);
    const visibleEvents = this.policy.filterEventsForActor(actor, events, { supplierEventIds: eventIds });
    const eventsById = new Map(visibleEvents.map((event) => [event.id, event]));
    const clock = this.readinessClock();

    const items = sortSupplierReadinessItems(
      requests
        .filter((request) => eventsById.has(request.eventId))
        .map((request) => buildSupplierReadinessItem({ ...request, assignmentStatus: supplierFacingAssignmentStatus({ status: request.status, assignmentStatus: request.assignmentStatus ?? 'pending_confirmation' }, eventsById.get(request.eventId)?.clientPortalStatus) }, supplierFacingEventRef(request, eventsById.get(request.eventId)), clock)),
    );

    return {
      generatedAt: clock.now.toISOString(),
      supplier: this.sanitizeSupplierForSupplier(supplier),
      counts: countByPriority(items),
      items,
    };
  }

  /** FL-022: PMCM sees the supplier-identical readiness item per request plus private review notes. */
  async pmcmSupplierReadinessBoard(actor: ResolvedEventOpsActor, eventId: string): Promise<PrismPmcmSupplierReadinessBoard> {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin], 'PMCM supplier readiness board', eventId);
    const event = await this.queries.eventWithDrafts(eventId);
    if (!event) throw new NotFoundException('Event not found');
    await this.policy.requireCanReadEvent(actor, event, 'PMCM supplier readiness board');

    const clock = this.readinessClock();
    const requests = await this.queries.supplierReadinessRequestsForEvent(eventId);
    const items = sortSupplierReadinessItems(
      requests.map((request) => buildPmcmSupplierReadinessItem(request, event, clock)),
    );
    return {
      generatedAt: clock.now.toISOString(),
      eventId,
      counts: countByPriority(items),
      items,
    };
  }

  private readinessClock(): SupplierReadinessClock {
    return createSupplierReadinessClock();
  }

  async pmcmCommandInbox(actor: ResolvedEventOpsActor, page = 0, pageSize = MAX_PMCM_COMMAND_INBOX_PAGE_SIZE) {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'PMCM command inbox');
    const { items, summary, hasMore } = await this.commandInboxItems(page, pageSize);
    return {
      generatedAt: new Date().toISOString(),
      summary,
      page: { index: page, size: pageSize, hasMore },
      counts: countBySeverity(items),
      items,
    };
  }

  /**
   * The Inbox's items grouped by event, for the PMCM Events cards. It reads a larger first page than the Inbox shows,
   * so each event's most urgent items are there even when the Inbox pages them.
   */
  async pmcmEventAttention(actor: ResolvedEventOpsActor, eventId?: string): Promise<PrismPmcmEventAttentionList> {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'PMCM event attention', eventId);
    const { items } = await this.commandInboxItems(0, PMCM_EVENT_ATTENTION_SCAN);
    // An event's own page lists everything waiting on it, not just the three a card has room for.
    const groups = eventId ? groupInboxItemsByEvent(items, Number.POSITIVE_INFINITY).filter((group) => group.eventId === eventId) : groupInboxItemsByEvent(items);
    return { generatedAt: new Date().toISOString(), items: groups };
  }

  private async commandInboxItems(page: number, pageSize: number) {
    const now = new Date();
    // Client decisions are a short, bounded list rather than a paged source, so they lead the first page only.
    const [pageData, clientDecisions] = await Promise.all([
      this.queries.pmcmCommandInbox(page, pageSize, now),
      page === 0 ? this.queries.pmcmClientDecisionInbox(now) : Promise.resolve(undefined),
    ]);
    const eventIds = [...new Set([
      ...(clientDecisions
        ? [...clientDecisions.revisionRequests, ...clientDecisions.proposalsAwaitingClient, ...clientDecisions.unsignedAddenda].map((row) => row.eventId)
        : []),
      ...pageData.events.map((event) => event.id),
      ...pageData.paymentMilestones.map((row) => row.eventId),
      ...pageData.quoteRequests.map((row) => row.eventId),
      ...pageData.coordinatorAssignments.map((row) => row.eventId),
      ...pageData.floorPlanDrafts.map((row) => row.eventId),
      ...pageData.postEventDocuments.map((row) => row.eventId),
      ...pageData.eventDayTasks.map((row) => row.eventId),
      ...pageData.urgentIssues.map((row) => row.eventId),
      ...pageData.fileReviews.map((row) => row.eventId),
      ...pageData.receiptsToVerify.flatMap((row) => (row.eventId ? [row.eventId] : [])),
      ...pageData.billingDisputes.map((row) => row.eventId),
      ...pageData.billingCorrections.map((row) => row.eventId),
      ...pageData.supplierPayouts.map((row) => row.eventId),
      ...pageData.unsentStatements.map((row) => row.eventId),
    ])];
    const [events, summary, requirementLabels, superseded] = await Promise.all([
      this.queries.pmcmCommandInboxEventRefs(eventIds),
      this.queries.pmcmCommandInboxSummary(),
      this.queries.fileRequirementLabels(pageData.fileReviews),
      this.queries.supersededSupplierFiles(pageData.fileReviews),
    ]);
    const items = collectPmcmCommandInboxItems({
      inquiries: pageData.inquiries,
      events,
      paymentMilestones: pageData.paymentMilestones,
      quoteRequests: pageData.quoteRequests,
      coordinatorAssignments: pageData.coordinatorAssignments,
      floorPlanDrafts: pageData.floorPlanDrafts,
      postEventDocuments: pageData.postEventDocuments,
      eventDayTasks: pageData.eventDayTasks,
      urgentIssues: pageData.urgentIssues,
      fileReviews: pageData.fileReviews
        .filter((file) => !superseded.has(file.id))
        .map((file) => ({ ...file, requirementLabel: requirementLabels.get(`${file.eventId}:${file.type}`) })),
      finance: {
        receiptsToVerify: pageData.receiptsToVerify,
        disputes: pageData.billingDisputes,
        corrections: pageData.billingCorrections,
        supplierPayouts: pageData.supplierPayouts,
        unsentStatements: pageData.unsentStatements,
      },
      clientDecisions,
      now,
    });
    return { items, summary, hasMore: pageData.hasMore };
  }


  async pmcmEventWorkspace(actor: ResolvedEventOpsActor, eventId: string, mappers: PmcmDashboardMappers) {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'PMCM event workspace', eventId);

    // One wave: the event row, the event-scoped batch and the context readers start together. The access check
    // needs only the event row and makes no database call, so nothing is returned before it passes.
    const [
      eventRow,
      [
      documents,
      briefings,
      supplierQuoteRequests,
      supplierQuotes,
      complianceChecks,
      billingSources,
      billingStatements,
      paymentMilestones,
      paymentRecords,
      postEventDocuments,
      eventInsights,
      floorPlanDrafts,
      auditLogs,
      notificationLogs,
      ocularVisit,
      ],
      [coordinatorAssignments, coordinatorCoverage, guestCheckIns, guestFeedback, registrationPlatform, guestAttendanceCount],
    ] = await Promise.all([
      this.queries.eventRow(eventId),
      this.queries.pmcmEventWorkspace(eventId),
      Promise.all([
        this.staffingReader.listAssignmentsForEvent(eventId),
        this.staffingReader.listCoverageForEvent?.(eventId) ?? Promise.resolve([]),
        this.guestReader.listCheckInsForEvent(eventId),
        this.guestReader.listFeedbackForEvent(eventId),
        this.registrationPlatformReader?.getByEventId(eventId) ?? Promise.resolve(null),
        this.guestReader.countCheckInsForEvent(eventId),
      ]),
    ]);
    if (!eventRow) throw new NotFoundException('Event not found');
    // The batch already read this event's drafts (same order), so the event carries them without a second query.
    const event = { ...eventRow, floorPlanDrafts: floorPlanDrafts.slice(0, MAX_EVENT_FLOORPLAN_DRAFTS) };
    await this.policy.requireCanReadEvent(actor, event, 'PMCM event workspace');

    return {
      event: mappers.mapEvent(event),
      documents: documents.map(mappers.mapDocument),
      briefings: briefings.map(mappers.mapBriefing),
      supplierQuoteRequests: supplierQuoteRequests.map(mappers.mapSupplierQuoteRequest),
      supplierQuotes: supplierQuotes.map(mappers.mapSupplierQuote),
      coordinatorAssignments: coordinatorAssignments.map(mappers.mapCoordinatorAssignment),
      coordinatorCoverage,
      complianceChecks: latestCheckPerRule(complianceChecks).map(mappers.mapComplianceCheck),
      billingSources: billingSources.map(mappers.mapBillingSource),
      billingStatements: billingStatements.map(mappers.mapBillingStatement),
      paymentMilestones: paymentMilestones.map((payment) =>
        mappers.mapPaymentMilestone(
          payment,
          paymentRecords.filter((record) => record.milestoneId === payment.id),
        ),
      ),
      paymentRecords: paymentRecords.map(mappers.mapPaymentRecord),
      postEventDocuments: postEventDocuments.map(mappers.mapPostEventDocument),
      eventInsights: eventInsights.map(mappers.mapEventInsight),
      floorPlanDrafts: floorPlanDrafts.map(mappers.mapFloorPlanDraft),
      auditLogs: auditLogs.map(mappers.mapAuditLog),
      notificationLogs: notificationLogs.map(mappers.mapNotificationLog),
      registrationPlatform: registrationPlatform ? mappers.mapRegistrationPlatform(registrationPlatform) : null,
      ocularVisit: ocularVisit ? mapPmcmOcularVisit(ocularVisit) : null,
      guestAttendanceCount,
      guestCheckIns,
      guestFeedback,
    };
  }

  async coordinatorReliabilityHistory(actor: ResolvedEventOpsActor, coordinatorId: string) {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'coordinator reliability history');
    const notes = await this.queries.coordinatorReliabilityHistory(coordinatorId);
    return notes.map((note) => ({
      id: note.id,
      eventId: note.eventId,
      eventName: note.event?.eventName ?? null,
      eventDate: note.event?.eventDate ? note.event.eventDate.toISOString().slice(0, 10) : null,
      assignmentId: note.assignmentId,
      assignmentRole: note.assignment?.role ?? null,
      note: note.note,
      severity: note.severity,
      createdAt: note.createdAt.toISOString(),
    }));
  }

  /** The event switcher, inquiries, directories and rules PMCM event pages use, in one parallel wave. */
  async pmcmReference(actor: ResolvedEventOpsActor, mappers: PmcmDashboardMappers) {
    await this.policy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'PMCM reference');
    const [[events, inquiries, users, complianceRules, supplierCategories, suppliers, balances], coordinators, coordinatorAssignments] = await Promise.all([
      this.queries.pmcmReference(),
      this.queries.activeCoordinators(),
      this.queries.boundedCoordinatorAssignments(),
    ]);
    return {
      events: events.map(mappers.mapEvent),
      inquiries: inquiries.map(mappers.mapInquiry),
      suppliers,
      supplierCategories,
      coordinators: coordinators.map(mappers.mapCoordinator),
      coordinatorAssignments: coordinatorAssignments.map(mappers.mapCoordinatorAssignment),
      complianceRules: complianceRules.map(mappers.mapComplianceRule),
      users: users.map(mappers.mapUser),
      outstandingBalanceByEvent: Object.fromEntries(balances.map((row) => [row.eventId, row._sum.remainingBalance ?? 0])),
    };
  }

  private async visibleEventPageForActor(actor: ResolvedEventOpsActor, cursor?: string) {
    const page = await this.queries.visibleEvents(actor, cursor);
    const eventIds = page.items.map((event) => event.id);
    return {
      ...page,
      items: this.policy.filterEventsForActor(actor, page.items, {
        supplierEventIds: actor.role === OpsUserRole.Supplier ? eventIds : undefined,
        coordinatorEventIds: actor.role === OpsUserRole.Coordinator ? eventIds : undefined,
      }),
    };
  }

  private async allVisibleEventsForActor(actor: ResolvedEventOpsActor) {
    const events: Awaited<ReturnType<EventReadModelQueries['visibleEvents']>>['items'] = [];
    let cursor: string | undefined;
    do {
      const page = await this.visibleEventPageForActor(actor, cursor);
      events.push(...page.items);
      cursor = page.pagination.hasMore ? (page.pagination.nextCursor ?? undefined) : undefined;
    } while (cursor);
    return events;
  }

  private async visibleEventsForActor(actor: ResolvedEventOpsActor) {
    return this.allVisibleEventsForActor(actor);
  }

  private async resolveSupplierForActor(actor: ResolvedEventOpsActor) {
    const supplier = await this.queries.supplierForActor(actor.supplierId, actor.email);
    if (!supplier) throw new NotFoundException('Supplier profile not found for actor');
    return supplier;
  }

  private sanitizeSupplierForSupplier(supplier: NonNullable<Awaited<ReturnType<EventReadModelQueries['supplierForActor']>>>,
  ) {
    const { reviews, reliabilityNotes, performanceNotes, aggregateRating, lastEventDate, pastEvents, ...safeSupplier } =
      supplier;
    return safeSupplier;
  }

  private withExpiredQuoteRequestStatus(request: OpsSupplierQuoteRequest) {
    return resolveQuoteRequestStatus(request);
  }
}
