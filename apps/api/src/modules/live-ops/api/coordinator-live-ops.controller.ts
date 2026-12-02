import { Controller, Get, Inject, Param, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import type { PrismVerifiedEventActor } from '@prism/types';
import { LIVE_OPS_READ_MODEL, type LiveOpsReadModel } from '@prism/contexts/read-models';

@Controller('coordinator')
export class CoordinatorLiveOpsController {
  constructor(
    @Inject(LIVE_OPS_READ_MODEL) private readonly readModel: LiveOpsReadModel,
    private readonly eventAccessPolicyService: EventAccessPolicyService,
  ) {}

  @Get('focus-role-view')
  @UseGuards(EventSessionGuard)
  focusRoleView(@VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    return this.readModel.getCoordinatorFocusRoleView(actor);
  }

  @Get('events/:eventId/role-view')
  @UseGuards(EventSessionGuard)
  roleView(@Param('eventId') eventId: string, @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    return this.readModel.getCoordinatorRoleView(eventId, actor);
  }

  @Get('events/:eventId/schedule')
  @UseGuards(EventSessionGuard)
  eventSchedule(@Param('eventId') eventId: string, @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    return this.readModel.getCoordinatorEventSchedule(eventId, actor);
  }
}
