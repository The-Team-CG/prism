import { Controller, UseGuards } from '@nestjs/common';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { inquiryDetailRoutes as routes, type CorrectInquiryDetailInput, type PrismVerifiedEventActor } from '@prism/types';
import { InquiryDetailCorrectionsService } from '../../application/onboarding/inquiry-detail-corrections.service';

@Controller()
@UseGuards(EventSessionGuard)
export class InquiryDetailCorrectionsController {
  constructor(private readonly corrections: InquiryDetailCorrectionsService) {}

  @Endpoint(routes.correct)
  correct(
    @RouteParam(routes.correct, 'inquiryId') inquiryId: string,
    @RouteBody(routes.correct) input: CorrectInquiryDetailInput,
    @VerifiedEventActor() actor: PrismVerifiedEventActor,
  ) {
    return this.corrections.correct(inquiryId, input, actor);
  }

  @Endpoint(routes.history)
  history(@RouteParam(routes.history, 'inquiryId') inquiryId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.corrections.history(inquiryId, actor);
  }
}
