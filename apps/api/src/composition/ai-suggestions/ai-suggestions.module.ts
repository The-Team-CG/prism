import { Module } from '@nestjs/common';
import { AccessControlModule } from '@prism/kernel/access-control';
import { DatabaseModule } from '@prism/kernel/database';
import { EventSessionModule } from '@prism/kernel/event-session';
import { CommercialModule } from '../../modules/commercial/commercial.module';
import { LiveOpsModule } from '../../modules/live-ops/live-ops.module';
import { ReadModelsModule } from '../../modules/read-models/read-models.module';
import { PlatformOpsModule } from '../../modules/platform-ops/platform-ops.module';
import { AiActionSteps } from './ai-action-steps';
import { AiSuggestionService } from './ai-suggestion.service';
import { AiSuggestionsController } from './ai-suggestions.controller';
import { EventDayIncidentsScheduler } from './event-day-incidents.scheduler';
import { EventDayIncidentsService } from './event-day-incidents.service';

@Module({
  imports: [DatabaseModule, AccessControlModule, EventSessionModule, CommercialModule, LiveOpsModule, ReadModelsModule, PlatformOpsModule],
  controllers: [AiSuggestionsController],
  providers: [AiSuggestionService, AiActionSteps, EventDayIncidentsService, EventDayIncidentsScheduler],
})
export class AiSuggestionsModule {}
