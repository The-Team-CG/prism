import { Module } from '@nestjs/common';
import { LifecycleAccountEmailRelinkerService } from './application/onboarding/lifecycle-account-email-relinker.service';
import { LIFECYCLE_ACCOUNT_EMAIL_RELINKER } from './contracts/account-email-relinker.port';
import { DatabaseModule } from '@prism/kernel/database';
import { AccessControlModule } from '@prism/kernel/access-control';
import { EventCoreModule } from '@prism/kernel/event-core';
import { EventSessionModule } from '@prism/kernel/event-session';
import { PlatformOpsModule } from '../platform-ops/platform-ops.module';
import { OperationsModule } from '../operations/operations.module';
import { CLIENT_ONBOARDING_COMMANDS, INQUIRY_COMMANDS } from './contracts/inquiry-onboarding.tokens';
import { OpsEventBriefingController } from './api/onboarding/event-briefing.controller';
import { OpsInquiriesController } from './api/onboarding/inquiries.controller';
import { ClientOnboardingWorkflowService } from './application/onboarding/client-onboarding-workflow.service';
import { InquiriesService } from './application/onboarding/inquiries.service';
import { InquiryConformeReminderScheduler } from './application/onboarding/inquiry-conforme-reminder.scheduler';
import { InquiryWorkflowService } from './application/onboarding/inquiry-workflow.service';
import { OpsComplianceController } from './api/compliance/compliance-rules.controller';
import { OpsEventComplianceController } from './api/compliance/event-compliance.controller';
import { COMPLIANCE_COMMANDS, COMPLIANCE_READER } from './contracts/compliance-ops.tokens';
import { ComplianceWorkflowService } from './application/compliance/compliance-workflow.service';
import { ComplianceReevaluationScheduler } from './application/compliance/compliance-reevaluation.scheduler';
import { EventAutoFreezeScheduler } from './application/change/event-auto-freeze.scheduler';
import { CLOSURE_COMMANDS, CLOSURE_READINESS_READER } from './contracts/closure-ops.tokens';
import { EventClosureService } from './application/closure/event-closure.service';
import { EventWrapUpReminderScheduler } from './application/closure/event-wrap-up-reminder.scheduler';
import { FileRequestsController, FileRequirementTemplatesController, OpsEventFileRequirementsController } from './api/files/event-file-requirements.controller';
import { FILE_REQUIREMENT_COMMANDS, FILE_REQUIREMENT_READER } from './contracts/file-ops.tokens';
import { DocumentVaultService } from './application/files/document-vault.service';
import { DOCUMENT_VAULT } from './contracts/document-vault.port';
import { FileRequirementsMatrixService } from './application/files/file-requirements-matrix.service';
import { FileRequirementCommandsService } from './application/files/file-requirement-commands.service';
import { FileRequirementReminderScheduler } from './application/files/file-requirement-reminder.scheduler';
import { EventDecisionController } from './api/decisions/event-decision.controller';
import { EventDecisionService } from './application/decisions/event-decision.service';
import { ChangeManagementController } from './api/change/change-management.controller';
import { ChangeManagementService } from './application/change/change-management.service';
import { ScopeChangeRequestController } from './api/change/scope-change-request.controller';
import { ScopeChangeRequestService } from './application/change/scope-change-request.service';
import { EventRiskAssessmentController } from './api/change/event-risk-assessment.controller';
import { EventRiskAssessmentService } from './application/change/event-risk-assessment.service';
import { EVENT_RISK_COMMANDS } from './contracts/event-risk-commands.port';
import { SCOPE_CHANGE_COMMANDS } from './contracts/scope-change-commands.port';
import { EventRiskRegisterService } from './application/change/event-risk-register.service';
import { EventRiskRegisterController } from './api/change/event-risk-register.controller';
import { InquiryContextNotesController } from './api/onboarding/inquiry-context-notes.controller';
import { PublicInquiryDraftController } from './api/onboarding/public-inquiry-draft.controller';
import { InquiryDraftService } from './application/onboarding/inquiry-draft.service';
import { InquiryDraftScheduler } from './application/onboarding/inquiry-draft.scheduler';
import { PortalUrlsModule } from '@prism/kernel/shared';
import { InquiryContextNotesService } from './application/onboarding/inquiry-context-notes.service';
import { AccreditationController } from './api/compliance/accreditation.controller';
import { AccreditationService } from './application/compliance/accreditation.service';
import { AddendumConformeController } from './api/change/addendum-conforme.controller';
import { AddendumConformeService } from './application/change/addendum-conforme.service';
import { AddendumWithdrawalController } from './api/change/addendum-withdrawal.controller';
import { AddendumWithdrawalService } from './application/change/addendum-withdrawal.service';
import { ClientEventDayViewController } from './api/client-visibility/client-event-day-view.controller';
import { EventPrivacyController } from './api/onboarding/event-privacy.controller';
import { EventPrivacyService } from './application/onboarding/event-privacy.service';
import { ClientEventDayViewService } from './application/client-visibility/client-event-day-view.service';
import { OcularVisitController } from './api/ocular-visit/ocular-visit.controller';
import { OcularVisitService } from './application/ocular-visit/ocular-visit.service';
import { EventPlanController } from './api/planning/event-plan.controller';
import { PlanningTemplatesController } from './api/planning/planning-templates.controller';
import { EventPlanService } from './application/planning/event-plan.service';
import { PlanningTemplatesService } from './application/planning/planning-templates.service';
import { EventClientFloorplanAccessController } from './api/client-visibility/event-client-floorplan-access.controller';
import { LifecyclePrivacyRedactorService } from './application/onboarding/lifecycle-privacy-redactor.service';
import { LIFECYCLE_PRIVACY_REDACTOR } from './contracts/privacy-redaction.port';
import { EventLifecycleReferenceModule } from './event-lifecycle-reference.module';
import { OperationsEventReferenceModule } from './operations-reference.module';
import { CommercialAddendumImpactModule } from '@prism/contexts/commercial';
import { ConfirmedCancellationFeeModule, ConformeCommercialSourceModule, EventDecisionSupplierOwnerModule } from '@prism/contexts/commercial';
import { EventLifecycleProjectionModule } from './event-lifecycle-projection.module';
import { FloorplanReferenceModule } from './floorplan-reference.module';
import { ClientFloorplanAccessModule } from './client-floorplan-access.module';
import { LifecycleFactsReaderModule } from '@prism/contexts/read-models/lifecycle-facts';
import { CommercialFactsReaderModule } from '@prism/contexts/read-models/commercial-facts-reader';
import { DateChangeFactsReaderModule } from '@prism/contexts/read-models/date-change-facts';
import { EventDateImpactController } from './api/change/event-date-impact.controller';
import { EventDateImpactService } from './application/change/event-date-impact.service';
import { AccountContactReadModelModule } from '@prism/contexts/read-models/account-contacts';
import { AccountInvitationReferenceModule } from '@prism/contexts/identity-access/account-invitation-reference';
import { ProposalReviewOwnerService } from './application/onboarding/proposal-review-owner.service';
import { PROPOSAL_REVIEW_OWNER } from './contracts/proposal-review-owner.port';
import { ClientCloseoutController } from './api/closure/client-closeout.controller';
import { ClientCloseoutService } from './application/closure/client-closeout.service';
import { TestimonialCanvaService } from './application/closure/testimonial-canva.service';
import { ConformeSigningController } from './api/onboarding/conforme-signing.controller';
import { InquiryDetailCorrectionsController } from './api/onboarding/inquiry-detail-corrections.controller';
import { InquiryDetailCorrectionsService } from './application/onboarding/inquiry-detail-corrections.service';
import { InquiryInfoRequestsController } from './api/onboarding/inquiry-info-requests.controller';
import { PublicInquiryQuestionsController } from './api/onboarding/public-inquiry-questions.controller';
import { InquiryInfoRequestsService } from './application/onboarding/inquiry-info-requests.service';
import { InquiryInfoRequestScheduler } from './application/onboarding/inquiry-info-request.scheduler';
import { ClientInquiriesController } from './api/onboarding/client-inquiries.controller';
import { ConformeSigningService } from './application/onboarding/conforme-signing.service';
import { ClientInquiriesService } from './application/onboarding/client-inquiries.service';
import { EventDayStartController } from './api/onboarding/event-day-start.controller';
import { EventDayStartService } from './application/onboarding/event-day-start.service';

@Module({
  imports: [
    DatabaseModule,
    PortalUrlsModule,
    EventCoreModule,
    PlatformOpsModule,
    OperationsModule,
    EventLifecycleReferenceModule,
    OperationsEventReferenceModule,
    CommercialAddendumImpactModule,
    EventDecisionSupplierOwnerModule,
    ConfirmedCancellationFeeModule,
    ConformeCommercialSourceModule,
    EventLifecycleProjectionModule,
    FloorplanReferenceModule,
    ClientFloorplanAccessModule,
    LifecycleFactsReaderModule,
    CommercialFactsReaderModule,
    DateChangeFactsReaderModule,
    AccountContactReadModelModule,
    AccountInvitationReferenceModule,
    AccessControlModule,
    EventSessionModule,
  ],
  controllers: [
    OpsInquiriesController,
    OpsEventBriefingController,
    OpsComplianceController,
    OpsEventComplianceController,
    OpsEventFileRequirementsController,
    FileRequestsController,
    FileRequirementTemplatesController,
    EventDecisionController,
    ChangeManagementController,
    ScopeChangeRequestController,
    EventRiskAssessmentController,
    EventRiskRegisterController,
    InquiryContextNotesController,
    PublicInquiryDraftController,
    AccreditationController,
    AddendumConformeController,
    AddendumWithdrawalController,
    ClientEventDayViewController,
    EventPrivacyController,
    OcularVisitController,
    PlanningTemplatesController,
    EventPlanController,
    EventDateImpactController,
    EventClientFloorplanAccessController,
    ClientCloseoutController,
    ConformeSigningController,
    InquiryDetailCorrectionsController,
    InquiryInfoRequestsController,
    PublicInquiryQuestionsController,
    ClientInquiriesController,
    EventDayStartController,
  ],
  providers: [
    LifecycleAccountEmailRelinkerService,
    { provide: LIFECYCLE_ACCOUNT_EMAIL_RELINKER, useExisting: LifecycleAccountEmailRelinkerService },
    InquiriesService,
    EventDayStartService,
    InquiryWorkflowService,
    ClientOnboardingWorkflowService,
    InquiryConformeReminderScheduler,
    { provide: INQUIRY_COMMANDS, useExisting: InquiriesService },
    { provide: CLIENT_ONBOARDING_COMMANDS, useExisting: ClientOnboardingWorkflowService },
    ComplianceWorkflowService,
    ComplianceReevaluationScheduler,
    EventAutoFreezeScheduler,
    { provide: COMPLIANCE_COMMANDS, useExisting: ComplianceWorkflowService },
    { provide: COMPLIANCE_READER, useExisting: ComplianceWorkflowService },
    EventClosureService,
    EventWrapUpReminderScheduler,
    { provide: CLOSURE_COMMANDS, useExisting: EventClosureService },
    { provide: CLOSURE_READINESS_READER, useExisting: EventClosureService },
    DocumentVaultService,
    { provide: DOCUMENT_VAULT, useExisting: DocumentVaultService },
    FileRequirementsMatrixService,
    { provide: FILE_REQUIREMENT_READER, useExisting: FileRequirementsMatrixService },
    FileRequirementCommandsService,
    FileRequirementReminderScheduler,
    { provide: FILE_REQUIREMENT_COMMANDS, useExisting: FileRequirementCommandsService },
    EventDecisionService,
    ChangeManagementService,
    ScopeChangeRequestService,
    { provide: SCOPE_CHANGE_COMMANDS, useExisting: ScopeChangeRequestService },
    EventRiskAssessmentService,
    { provide: EVENT_RISK_COMMANDS, useExisting: EventRiskAssessmentService },
    EventRiskRegisterService,
    InquiryContextNotesService,
    InquiryDraftService,
    InquiryDraftScheduler,
    AccreditationService,
    AddendumConformeService,
    AddendumWithdrawalService,
    ClientEventDayViewService,
    EventPrivacyService,
    OcularVisitService,
    PlanningTemplatesService,
    EventPlanService,
    EventDateImpactService,
    ProposalReviewOwnerService,
    { provide: PROPOSAL_REVIEW_OWNER, useExisting: ProposalReviewOwnerService },
    LifecyclePrivacyRedactorService,
    { provide: LIFECYCLE_PRIVACY_REDACTOR, useExisting: LifecyclePrivacyRedactorService },
    ClientCloseoutService,
    TestimonialCanvaService,
    ConformeSigningService,
    ClientInquiriesService,
    InquiryDetailCorrectionsService,
    InquiryInfoRequestsService,
    InquiryInfoRequestScheduler,
  ],
  exports: [
    InquiriesService,
    InquiryWorkflowService,
    ClientOnboardingWorkflowService,
    INQUIRY_COMMANDS,
    CLIENT_ONBOARDING_COMMANDS,
    ComplianceWorkflowService,
    COMPLIANCE_COMMANDS,
    COMPLIANCE_READER,
    EventClosureService,
    CLOSURE_COMMANDS,
    CLOSURE_READINESS_READER,
    DocumentVaultService,
    DOCUMENT_VAULT,
    FileRequirementsMatrixService,
    FILE_REQUIREMENT_READER,
    FILE_REQUIREMENT_COMMANDS,
    ChangeManagementService,
    EVENT_RISK_COMMANDS,
    SCOPE_CHANGE_COMMANDS,
    LIFECYCLE_ACCOUNT_EMAIL_RELINKER,
    LIFECYCLE_PRIVACY_REDACTOR,
    PROPOSAL_REVIEW_OWNER,
    EventLifecycleReferenceModule,
    EventLifecycleProjectionModule,
    FloorplanReferenceModule,
    OperationsEventReferenceModule,
    ClientFloorplanAccessModule,
  ],
})
export class EventLifecycleModule {}
