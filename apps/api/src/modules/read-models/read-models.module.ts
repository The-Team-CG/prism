import { AiScorecardController } from './api/ai-scorecard.controller';
import { LessonsController } from './api/lessons.controller';
import { LessonsReadModelsService } from './application/services/lessons-read-models.service';
import { AiScorecardReadModelsService } from './application/services/ai-scorecard-read-models.service';
import { EventDayIncidentReadModelsService } from './application/services/event-day-incident-read-models.service';
import { EVENT_DAY_INCIDENT_READ_MODEL } from './contracts/ports/event-day-incident-read-model.port';
import { AiSmallJobsReadModelsService } from './application/services/ai-small-jobs-read-models.service';
import { AI_SMALL_JOBS_READ_MODEL } from './contracts/ports/ai-small-jobs-read-model.port';
import { AiPracticesReadModelsService } from './application/services/ai-practices-read-models.service';
import { AI_PRACTICES_READ_MODEL } from './contracts/ports/ai-practices-read-model.port';
import { PrismChatReadModelsService } from './application/services/prism-chat-read-models.service';
import { PortalChatReadModelsService } from './application/services/portal-chat-read-models.service';
import { Module } from '@nestjs/common';
import { DatabaseModule } from '@prism/kernel/database';
import { AccessControlModule } from '@prism/kernel/access-control';
import { EventLifecycleModule } from '../event-lifecycle/event-lifecycle.module';
import { OperationsEventReferenceModule } from '@prism/contexts/event-lifecycle/operations-reference';
import { FloorplanModule } from '../floorplan/floorplan.module';
import { OperationsModule } from '../operations/operations.module';
import { IdentityAccessModule } from '../identity-access/identity-access.module';
import { EventSessionModule } from '@prism/kernel/event-session';
import { CommercialModule } from '../commercial/commercial.module';
import { PlatformOpsModule } from '../platform-ops/platform-ops.module';
import { OpsBillingController } from './api/billing.controller';
import { OpsClientController } from './api/client-workspace.controller';
import { OpsStageChecklistController } from './api/stage-checklist.controller';
import { OpsEventReadsController } from './api/events.controller';
import { OpsDecisionLogController } from './api/decision-log.controller';
import { DecisionLogReadModelsService } from './application/services/decision-log-read-models.service';
import { OpsHandoffBriefController } from './api/handoff-brief.controller';
import { HandoffBriefReadModelsService } from './application/services/handoff-brief-read-models.service';
import { OpsRunSheetController } from './api/run-sheet.controller';
import { RunSheetReadModelsService } from './application/services/run-sheet-read-models.service';
import { OpsPmcmCommandInboxController } from './api/pmcm-command-inbox.controller';
import { OpsPmcmDashboardController } from './api/pmcm-dashboard.controller';
import { OpsSupplierWorkspaceReadsController } from './api/supplier-workspace.controller';
import { OpsPmcmSupplierEngagementsController } from './api/pmcm-supplier-engagements.controller';
import {
  BILLING_READ_MODEL,
  CLIENT_EVENT_READ_MODEL,
  PMCM_EVENT_READ_MODEL,
  SUPPLIER_EVENT_READ_MODEL,
} from './contracts/ports/event-read-models.tokens';
import { EventReadModelQueries } from './application/queries/event-read-models.queries';
import { EventReadModelsService } from './application/services/event-read-models.service';
import { LiveOpsReadModelsService } from './application/services/live-ops-read-models.service';
import { PlatformReferenceReadModelsService } from './application/services/platform-reference-read-models.service';
import { PlatformRetentionReadModelsService } from './application/services/platform-retention-read-models.service';
import { LIVE_OPS_READ_MODEL } from './contracts/ports/live-ops-read-models.tokens';
import { GuestEventProjectionModule } from './guest-event-projection.module';
import { CommercialFactsReaderModule } from './commercial-facts-reader.module';
import { PmcmSupplierEventHeadersQueries } from './application/queries/pmcm-supplier-event-headers.queries';
import { PmcmSupplierEngagementsService } from './application/services/pmcm-supplier-engagements.service';
import { PmcmOverviewQueries } from './application/queries/pmcm-overview.queries';
import { PmcmOverviewService } from './application/services/pmcm-overview.service';
import { OpsPmcmOverviewController } from './api/pmcm-overview.controller';

@Module({
  imports: [
    DatabaseModule,
    EventSessionModule,
    AccessControlModule,
    OperationsModule,
    CommercialModule,
    FloorplanModule,
    PlatformOpsModule,
    EventLifecycleModule,
    OperationsEventReferenceModule,
    IdentityAccessModule,
    GuestEventProjectionModule,
    CommercialFactsReaderModule,
  ],
  controllers: [
    AiScorecardController,
    LessonsController,
    OpsBillingController,
    OpsClientController,
    OpsStageChecklistController,
    OpsEventReadsController,
    OpsDecisionLogController,
    OpsHandoffBriefController,
    OpsPmcmCommandInboxController,
    OpsPmcmDashboardController,
    OpsRunSheetController,
    OpsSupplierWorkspaceReadsController,
    OpsPmcmSupplierEngagementsController,
    OpsPmcmOverviewController,
  ],
  providers: [
    EventReadModelQueries,
    PmcmSupplierEventHeadersQueries,
    EventReadModelsService,
    PmcmSupplierEngagementsService,
    PmcmOverviewQueries,
    PmcmOverviewService,
    LiveOpsReadModelsService,
    HandoffBriefReadModelsService,
    DecisionLogReadModelsService,
    RunSheetReadModelsService,
    PlatformReferenceReadModelsService,
    PlatformRetentionReadModelsService,
    EventDayIncidentReadModelsService,
    { provide: EVENT_DAY_INCIDENT_READ_MODEL, useExisting: EventDayIncidentReadModelsService },
    AiSmallJobsReadModelsService,
    PrismChatReadModelsService,
    PortalChatReadModelsService,
    AiScorecardReadModelsService,
    LessonsReadModelsService,
    { provide: AI_SMALL_JOBS_READ_MODEL, useExisting: AiSmallJobsReadModelsService },
    AiPracticesReadModelsService,
    { provide: AI_PRACTICES_READ_MODEL, useExisting: AiPracticesReadModelsService },
    { provide: LIVE_OPS_READ_MODEL, useExisting: LiveOpsReadModelsService },
    { provide: PMCM_EVENT_READ_MODEL, useExisting: EventReadModelsService },
    { provide: CLIENT_EVENT_READ_MODEL, useExisting: EventReadModelsService },
    { provide: SUPPLIER_EVENT_READ_MODEL, useExisting: EventReadModelsService },
    { provide: BILLING_READ_MODEL, useExisting: EventReadModelsService },
  ],
  exports: [
    EventReadModelQueries,
    EventReadModelsService,
    PMCM_EVENT_READ_MODEL,
    CLIENT_EVENT_READ_MODEL,
    SUPPLIER_EVENT_READ_MODEL,
    BILLING_READ_MODEL,
    LIVE_OPS_READ_MODEL,
    PlatformReferenceReadModelsService,
    PlatformRetentionReadModelsService,
    EVENT_DAY_INCIDENT_READ_MODEL,
    AI_SMALL_JOBS_READ_MODEL,
    AI_PRACTICES_READ_MODEL,
    PrismChatReadModelsService,
    PortalChatReadModelsService,
    GuestEventProjectionModule,
    CommercialFactsReaderModule,
  ],
})
export class ReadModelsModule {}
