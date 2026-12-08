import { Controller, UseGuards } from '@nestjs/common';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint } from '@prism/kernel/shared';
import { clientInquiryRoutes as routes, type PrismVerifiedEventActor } from '@prism/types';
import { ClientInquiriesService } from '../../application/onboarding/client-inquiries.service';

@Controller()
@UseGuards(EventSessionGuard)
export class ClientInquiriesController {
  constructor(private readonly clientInquiries: ClientInquiriesService) {}

  @Endpoint(routes.mine)
  mine(@VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.clientInquiries.mine(actor);
  }
}
