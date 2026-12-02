import { BadRequestException, Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { OpsUserRole } from '@prism/kernel/event-core';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint } from '@prism/kernel/shared';
import { endOfDayRecapRoutes as routes, type PrismVerifiedEventActor } from '@prism/types';
import { EndOfDayRecapService } from '../../application/notifications/end-of-day-recap.service';

/** UAT 7.5: a PMCM admin emails themselves today's recap so far. Routes come from `endOfDayRecapRoutes` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class EndOfDayRecapController {
  constructor(
    private readonly recap: EndOfDayRecapService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.sendNow)
  async sendNow(@VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.access.resolveActor({}, verifiedActor);
    await this.access.requireActorRole(actor, [OpsUserRole.PmcmAdmin], 'end-of-day recap');
    const email = actor.email?.trim();
    if (!email) throw new BadRequestException('Your account needs an email address to receive the recap');
    return this.recap.sendNow(email);
  }
}
