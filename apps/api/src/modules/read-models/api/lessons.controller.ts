import { Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteQuery } from '@prism/kernel/shared';
import { lessonsRoutes as routes, type LessonsQuery, type PrismVerifiedEventActor } from '@prism/types';
import { LessonsReadModelsService } from '../application/services/lessons-read-models.service';

@Controller()
@UseGuards(EventSessionGuard)
export class LessonsController {
  constructor(
    private readonly lessons: LessonsReadModelsService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.search)
  search(@RouteQuery(routes.search) query: LessonsQuery, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.lessons.search(query, this.access.resolveActor({}, verified));
  }
}
