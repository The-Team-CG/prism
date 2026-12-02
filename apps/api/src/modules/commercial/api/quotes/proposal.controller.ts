import { Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteParam } from '@prism/kernel/shared';
import { proposalRoutes as routes, type PrismVerifiedEventActor } from '@prism/types';
import { ProposalLifecycleService } from '../../application/quotes/proposal-lifecycle.service';
import { CommunicationService } from '../../application/suppliers/communication.service';

/** The proposal's draft source and its conversation. Routes come from `proposalRoutes` in `@prism/types` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class ProposalController {
  constructor(
    private readonly proposals: ProposalLifecycleService,
    private readonly communication: CommunicationService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.draftSource)
  async draftSource(@RouteParam(routes.draftSource, 'eventId') eventId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return { draft: await this.proposals.proposalDraftSource(eventId, this.access.resolveActor({}, verified)) };
  }

  @Endpoint(routes.conversation)
  conversation(@RouteParam(routes.conversation, 'eventId') eventId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.communication.openProposalConversation(eventId, this.access.resolveActor({}, verified));
  }
}
