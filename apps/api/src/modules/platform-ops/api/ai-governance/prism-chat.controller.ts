import { Controller, Res, UseGuards } from '@nestjs/common';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { RouteBody, RouteParam, StreamEndpoint, writeEventStream } from '@prism/kernel/shared';
import { prismChatRoutes as routes, type AskPrismChatInput, type PrismVerifiedEventActor } from '@prism/types';
import type { Response } from 'express';
import { PrismChatService } from '../../application/ai-governance/prism-chat/prism-chat.service';

@Controller()
@UseGuards(EventSessionGuard)
export class PrismChatController {
  constructor(private readonly chat: PrismChatService) {}

  @StreamEndpoint(routes.ask)
  async ask(
    @RouteParam(routes.ask, 'eventId') eventId: string,
    @RouteBody(routes.ask) body: AskPrismChatInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
    @Res() response: Response,
  ) {
    const run = await this.chat.start(eventId, body, verified);
    await writeEventStream(routes.ask, response, async (send, signal) => {
      const answer = await run({ signal, onPreview: (program) => send({ type: 'preview', program }) });
      send({ type: 'answer', answer });
    });
  }
}
