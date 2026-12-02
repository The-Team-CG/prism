import type {
  CreateAccreditationRequirementInput,
  CreateEventRiskInput,
  CreateLogisticsBookingInput,
  PrismAccreditationRequirement,
  PrismApprovedClientAccount,
  PrismEventClientAccess,
  PrismEventRisk,
  PrismLogisticsBooking,
  UpdateAccreditationRequirementInput,
  UpdateEventRiskInput,
  StartEventDayResult,
  ClientTestimonialModerationInput,
  CreateComplianceRiskInput,
  UpdateComplianceRiskInput,
  PrismArchiveComparisonRow,
  PrismCancellationSummary,
  PrismClientCloseoutResponse,
  PrismComplianceRisk,
  PrismComplianceRun,
  PrismEventDayStatusFeed,
  PrismFloorPlanSnapshotVersion,
  PrismLogisticsCompletion,
  PrismPostEventDocument,
  PrismVenueConfirmationTask,
  RecordLogisticsCompletionInput,
  ResolveVenueConfirmationInput,
  CreateComplianceRuleInput,
  UpdateComplianceRuleInput,
  PrismEvent,
  PrismPmcmOcularVisit,
  RecordActualEventEndInput,
  ScheduleOcularVisitInput,
  SetClientEventDayViewInput,
  SetEventModulesInput,
  SetEventPrivacyInput,
  SetEventCoverInput,
  WaiveOcularVisitInput,
  CreateFloorPlanDraftInput,
  PrismCloseGates,
  PrismComplianceCheck,
  PrismComplianceRule,
  PrismEventInsight,
  PrismEventWrapUp,
  PrismFloorPlanDraft,
  ResolveComplianceInput,
  RunComplianceInput,
  StartEventWrapUpInput,
  UpdateEventWrapUpInput,
} from "@prism/types";

export interface EventOpsLifecycleContract {
  lifecycle: {
    scheduleOcularVisit(eventId: string, input: ScheduleOcularVisitInput): Promise<PrismPmcmOcularVisit>;
    completeOcularVisit(eventId: string): Promise<PrismPmcmOcularVisit>;
    waiveOcularVisit(eventId: string, input: WaiveOcularVisitInput): Promise<PrismPmcmOcularVisit>;
    setModules(eventId: string, input: SetEventModulesInput): Promise<{ eventId: string; disabledModules: SetEventModulesInput["disabledModules"] }>;
    setPrivacy(eventId: string, input: SetEventPrivacyInput): Promise<{ eventId: string; privacy: SetEventPrivacyInput["privacy"] }>;
    setCover(eventId: string, input: SetEventCoverInput): Promise<{ eventId: string; coverObjectId: string | null }>;
    setClientEventDayView(eventId: string, input: SetClientEventDayViewInput): Promise<PrismEvent>;
    archive(eventId: string, overrideReason?: string): Promise<PrismEvent>;
    recordActualEnd(eventId: string, input: RecordActualEventEndInput): Promise<PrismEvent>;
    startEventDay(eventId: string): Promise<StartEventDayResult>;
    eventDayStatusFeed(eventId: string): Promise<PrismEventDayStatusFeed>;
    cancellationSummary(eventId: string): Promise<PrismCancellationSummary>;
    venueConfirmations(eventId: string): Promise<PrismVenueConfirmationTask[]>;
    resolveVenueConfirmation(eventId: string, taskId: string, input: ResolveVenueConfirmationInput): Promise<PrismVenueConfirmationTask>;
  };
  risks: {
    list(eventId: string): Promise<PrismEventRisk[]>;
    loadStandard(eventId: string): Promise<PrismEventRisk[]>;
    create(eventId: string, input: CreateEventRiskInput): Promise<PrismEventRisk>;
    update(eventId: string, riskId: string, input: UpdateEventRiskInput): Promise<PrismEventRisk>;
  };
  closure: {
    closeGates(eventId: string): Promise<PrismCloseGates>;
    insights(eventId: string): Promise<PrismEventInsight[]>;
    generateInsights(eventId: string): Promise<PrismEventInsight>;
    wrapUp(eventId: string): Promise<PrismEventWrapUp | null>;
    startWrapUp(eventId: string, input: StartEventWrapUpInput): Promise<PrismEventWrapUp>;
    updateWrapUp(eventId: string, input: UpdateEventWrapUpInput): Promise<PrismEventWrapUp>;
    logisticsBookings(eventId: string): Promise<PrismLogisticsBooking[]>;
    createLogisticsBooking(eventId: string, input: CreateLogisticsBookingInput): Promise<PrismLogisticsBooking>;
    compareArchived(eventIds: string[]): Promise<PrismArchiveComparisonRow[]>;
    completePostEventDocument(eventId: string, documentId: string): Promise<PrismPostEventDocument>;
    logisticsCompletion(eventId: string): Promise<PrismLogisticsCompletion | null>;
    recordLogisticsCompletion(eventId: string, input: RecordLogisticsCompletionInput): Promise<PrismLogisticsCompletion>;
    clientCloseoutModeration(eventId: string): Promise<(PrismClientCloseoutResponse & { actorEmail?: string | null }) | null>;
    moderateClientCloseout(eventId: string, input: ClientTestimonialModerationInput): Promise<PrismClientCloseoutResponse>;
  };
  compliance: {
    listRules(): Promise<PrismComplianceRule[]>;
    createRule(input: CreateComplianceRuleInput): Promise<PrismComplianceRule>;
    updateRule(ruleId: string, input: UpdateComplianceRuleInput): Promise<PrismComplianceRule>;
    resolve(eventId: string, checkId: string, input: ResolveComplianceInput): Promise<PrismComplianceCheck>;
    run(eventId: string, input: RunComplianceInput): Promise<PrismComplianceCheck[]>;
    runs(eventId: string): Promise<PrismComplianceRun[]>;
    risks(eventId: string): Promise<PrismComplianceRisk[]>;
    createRisk(eventId: string, input: CreateComplianceRiskInput): Promise<PrismComplianceRisk>;
    updateRisk(eventId: string, riskId: string, input: UpdateComplianceRiskInput): Promise<PrismComplianceRisk>;
    accreditationRequirements(eventId: string): Promise<PrismAccreditationRequirement[]>;
    createAccreditationRequirement(eventId: string, input: CreateAccreditationRequirementInput): Promise<PrismAccreditationRequirement>;
    updateAccreditationRequirement(eventId: string, requirementId: string, input: UpdateAccreditationRequirementInput): Promise<PrismAccreditationRequirement>;
  };
  floorplans: {
    createDraft(eventId: string, input: CreateFloorPlanDraftInput): Promise<PrismFloorPlanDraft>;
    submitDraft(eventId: string, draftId: string): Promise<PrismFloorPlanDraft>;
    approveDraft(eventId: string, draftId: string): Promise<PrismFloorPlanDraft>;
    reopenPreference(eventId: string, draftId: string): Promise<PrismFloorPlanDraft>;
    history(eventId: string, draftId: string): Promise<PrismFloorPlanSnapshotVersion[]>;
    clientAccess(eventId: string): Promise<PrismEventClientAccess>;
    searchClientCandidates(eventId: string, query: string): Promise<PrismApprovedClientAccount[]>;
    grantClientAccess(eventId: string, userId: string): Promise<PrismEventClientAccess>;
    revokeClientAccess(eventId: string, userId: string): Promise<PrismEventClientAccess>;
    plan<TPlan = unknown>(planId: string): Promise<TPlan>;
    savePlan<TPlan = unknown>(planId: string, body: unknown): Promise<TPlan>;
  };
}
