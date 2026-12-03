import { Module } from '@nestjs/common';
import { AccessControlModule } from '@prism/kernel/access-control';
import { DatabaseModule } from '@prism/kernel/database';
import { EventSessionModule } from '@prism/kernel/event-session';
import { CommercialModule } from '../../modules/commercial/commercial.module';
import { PlatformOpsModule } from '../../modules/platform-ops/platform-ops.module';
import { AiActionSteps } from './ai-action-steps';
import { AiSuggestionService } from './ai-suggestion.service';
import { AiSuggestionsController } from './ai-suggestions.controller';

@Module({
  imports: [DatabaseModule, AccessControlModule, EventSessionModule, CommercialModule, PlatformOpsModule],
  controllers: [AiSuggestionsController],
  providers: [AiSuggestionService, AiActionSteps],
})
export class AiSuggestionsModule {}
