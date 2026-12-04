import { Module } from '@nestjs/common';
import { AccessControlModule } from '@prism/kernel/access-control';
import { DatabaseModule } from '@prism/kernel/database';
import { EventSessionModule } from '@prism/kernel/event-session';
import { PortalUrlsModule } from '@prism/kernel/shared';
import { CommercialModule } from '../../modules/commercial/commercial.module';
import { LiveOpsModule } from '../../modules/live-ops/live-ops.module';
import { ReadModelsModule } from '../../modules/read-models/read-models.module';
import { PlatformOpsModule } from '../../modules/platform-ops/platform-ops.module';
import { AiActionSteps } from './ai-action-steps';
import { AiSuggestionService } from './ai-suggestion.service';
import { AiSuggestionsController } from './ai-suggestions.controller';
import { AiAutonomyController } from './ai-autonomy.controller';
import { AiAutonomyService } from './ai-autonomy.service';
import { SmallJobsScheduler } from './small-jobs.scheduler';
import { SmallJobsService } from './small-jobs.service';
import { FollowUpsService } from './follow-ups.service';
import { EventDayIncidentsScheduler } from './event-day-incidents.scheduler';
import { EventDayIncidentsService } from './event-day-incidents.service';
import { ItilPracticesScheduler } from './itil-practices.scheduler';
import { RepeatProblemsService } from './repeat-problems.service';
import { RiskCheckService } from './risk-check.service';
import { StageTargetsService } from './stage-targets.service';
import { ChangeImpactService } from './change-impact.service';
import { EventLifecycleModule } from '../../modules/event-lifecycle/event-lifecycle.module';

@Module({
  imports: [DatabaseModule, PortalUrlsModule, AccessControlModule, EventSessionModule, CommercialModule, EventLifecycleModule, LiveOpsModule, ReadModelsModule, PlatformOpsModule],
  controllers: [AiSuggestionsController, AiAutonomyController],
  providers: [AiSuggestionService, AiActionSteps, EventDayIncidentsService, EventDayIncidentsScheduler, SmallJobsService, SmallJobsScheduler, FollowUpsService, AiAutonomyService, RepeatProblemsService, RiskCheckService, StageTargetsService, ChangeImpactService, ItilPracticesScheduler],
})
export class AiSuggestionsModule {}
