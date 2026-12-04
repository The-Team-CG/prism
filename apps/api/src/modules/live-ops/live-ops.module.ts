import { Module } from '@nestjs/common';
import { DatabaseModule } from '@prism/kernel/database';
import { AccessControlModule } from '@prism/kernel/access-control';
import { EventCoreModule } from '@prism/kernel/event-core';
import { IdentityAccessModule } from '../identity-access/identity-access.module';
import { EventSessionModule } from '@prism/kernel/event-session';
import { PlatformOpsModule } from '../platform-ops/platform-ops.module';
import { OperationsModule } from '../operations/operations.module';
import { OperationsEventReferenceModule } from '@prism/contexts/event-lifecycle/operations-reference';
import { LiveOpsReferenceModule } from '@prism/contexts/operations/live-ops-reference';
import { CommercialModule } from '../commercial/commercial.module';
import { ReadModelsModule } from '../read-models/read-models.module';
import { AccountContactReadModelModule } from '../read-models/account-contact-read-model.module';
import { CoordinatorLiveOpsController } from './api/coordinator-live-ops.controller';
import { EventLiveOpsController } from './api/event-live-ops.controller';
import { SupplierLiveOpsController } from './api/supplier-live-ops.controller';
import { EventLiveOpsCommandService } from './application/event-live-ops-command.service';
import { LIVE_OPS_COMMANDS } from './contracts/live-ops-commands.port';
import { CoordinatorLiveOpsCommandService } from './application/coordinator-live-ops-command.service';
import { LiveOpsTaskIssueCommandService } from './application/live-ops-task-issue-command.service';
import { EventScheduleService } from './application/event-schedule.service';
import { LiveOpsOverdueTaskNotificationService } from './application/overdue-task-notification.service';
import { LiveOpsOverdueTaskNotificationScheduler } from './application/overdue-task-notification.scheduler';

@Module({
  imports: [
    DatabaseModule,
    AccessControlModule,
    EventCoreModule,
    PlatformOpsModule,
    OperationsModule,
    OperationsEventReferenceModule,
    LiveOpsReferenceModule,
    CommercialModule,
    ReadModelsModule,
    AccountContactReadModelModule,
    IdentityAccessModule,
    EventSessionModule,
  ],
  controllers: [EventLiveOpsController, CoordinatorLiveOpsController, SupplierLiveOpsController],
  providers: [
    CoordinatorLiveOpsCommandService,
    LiveOpsTaskIssueCommandService,
    EventLiveOpsCommandService,
    { provide: LIVE_OPS_COMMANDS, useExisting: EventLiveOpsCommandService },
    EventScheduleService,
    LiveOpsOverdueTaskNotificationService,
    LiveOpsOverdueTaskNotificationScheduler,
  ],
  exports: [EventLiveOpsCommandService, EventScheduleService, LIVE_OPS_COMMANDS],
})
export class LiveOpsModule {}
