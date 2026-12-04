import { Controller, UseGuards } from '@nestjs/common';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { prismChatRoutes as routes, type AskPrismChatInput, type PrismVerifiedEventActor } from '@prism/types';
import { PrismChatService } from '../../application/ai-governance/prism-chat/prism-chat.service';

@Controller()
@UseGuards(EventSessionGuard)
export class PrismChatController {
  constructor(private readonly chat: PrismChatService) {}

  @Endpoint(routes.ask)
  ask(
    @RouteParam(routes.ask, 'eventId') eventId: string,
    @RouteBody(routes.ask) body: AskPrismChatInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.chat.ask(eventId, body, verified);
  }
}
