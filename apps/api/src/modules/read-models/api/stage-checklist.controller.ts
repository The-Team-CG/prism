import { Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteParam } from '@prism/kernel/shared';
import { eventStageRoutes as routes, type PrismVerifiedEventActor } from '@prism/types';
import { EventReadModelsService } from '../application/services/event-read-models.service';

@Controller()
@UseGuards(EventSessionGuard)
export class OpsStageChecklistController {
  constructor(
    private readonly eventReadModelsService: EventReadModelsService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.checklist)
  checklist(@RouteParam(routes.checklist, 'eventId') eventId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.eventReadModelsService.stageChecklist(this.access.resolveActor({}, verified), eventId);
  }
}
