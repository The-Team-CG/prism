import { Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteQuery } from '@prism/kernel/shared';
import { aiScorecardRoutes as routes, type AiScorecardQuery, type PrismVerifiedEventActor } from '@prism/types';
import { AiScorecardReadModelsService } from '../application/services/ai-scorecard-read-models.service';

@Controller()
@UseGuards(EventSessionGuard)
export class AiScorecardController {
  constructor(
    private readonly scorecards: AiScorecardReadModelsService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.get)
  get(@RouteQuery(routes.get) query: AiScorecardQuery, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.scorecards.scorecard(query, this.access.resolveActor({}, verified));
  }
}
