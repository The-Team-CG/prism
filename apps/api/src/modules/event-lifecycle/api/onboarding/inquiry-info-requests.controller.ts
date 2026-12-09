import { Controller, UseGuards } from '@nestjs/common';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { inquiryInfoRequestRoutes as routes, type AskInquiryClientInput, type PrismVerifiedEventActor } from '@prism/types';
import { InquiryInfoRequestsService } from '../../application/onboarding/inquiry-info-requests.service';

@Controller()
@UseGuards(EventSessionGuard)
export class InquiryInfoRequestsController {
  constructor(private readonly requests: InquiryInfoRequestsService) {}

  @Endpoint(routes.ask)
  ask(
    @RouteParam(routes.ask, 'inquiryId') inquiryId: string,
    @RouteBody(routes.ask) input: Required<AskInquiryClientInput>,
    @VerifiedEventActor() actor: PrismVerifiedEventActor,
  ) {
    return this.requests.ask(inquiryId, input, actor);
  }

  @Endpoint(routes.list)
  list(@RouteParam(routes.list, 'inquiryId') inquiryId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.requests.list(inquiryId, actor);
  }

  @Endpoint(routes.cancel)
  cancel(
    @RouteParam(routes.cancel, 'inquiryId') inquiryId: string,
    @RouteParam(routes.cancel, 'requestId') requestId: string,
    @VerifiedEventActor() actor: PrismVerifiedEventActor,
  ) {
    return this.requests.cancel(inquiryId, requestId, actor);
  }
}
