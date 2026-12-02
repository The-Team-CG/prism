import { Controller, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { quoteRevisionRoutes as routes, type AskQuoteRevisionInput, type PrismVerifiedEventActor } from '@prism/types';
import { CommercialWorkflowService } from '../../application/quotes/commercial-workflow.service';

/** PMCM asking a supplier for a revised quote, and a quote's versions. Routes come from `quoteRevisionRoutes` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class QuoteRevisionsController {
  constructor(
    private readonly commercial: CommercialWorkflowService,
    private readonly access: EventAccessPolicyService,
  ) {}

  @Endpoint(routes.ask)
  ask(
    @RouteParam(routes.ask, 'eventId') eventId: string,
    @RouteParam(routes.ask, 'quoteId') quoteId: string,
    @RouteBody(routes.ask) body: AskQuoteRevisionInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.commercial.askForQuoteRevision(eventId, quoteId, body, this.access.resolveActor({}, verified));
  }

  @Endpoint(routes.versions)
  versions(
    @RouteParam(routes.versions, 'eventId') eventId: string,
    @RouteParam(routes.versions, 'quoteId') quoteId: string,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.commercial.quoteVersions(eventId, quoteId, this.access.resolveActor({}, verified));
  }
}
