import { Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody } from '@prism/kernel/shared';
import { aiAutonomyRoutes as routes, type PrismVerifiedEventActor, type UpdateAiAutonomyInput } from '@prism/types';
import { AiAutonomyService } from './ai-autonomy.service';

@Controller()
@UseGuards(EventSessionGuard)
export class AiAutonomyController {
  constructor(
    private readonly autonomy: AiAutonomyService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.get)
  read(@VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.autonomy.read({ ...this.access.resolveActor({}, verified), explicit: true });
  }

  @Endpoint(routes.update)
  update(@RouteBody(routes.update) body: UpdateAiAutonomyInput, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.autonomy.update(body, { ...this.access.resolveActor({}, verified), explicit: true });
  }
}
