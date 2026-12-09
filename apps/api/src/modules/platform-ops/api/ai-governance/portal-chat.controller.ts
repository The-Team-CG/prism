import { Controller, Req, Res, UseGuards } from '@nestjs/common';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { RouteBody, RouteParam, StreamEndpoint, writeEventStream } from '@prism/kernel/shared';
import { portalChatRoutes as routes, type AskPrismChatInput, type PortalChatStreamEvent, type PrismVerifiedEventActor } from '@prism/types';
import type { Request, Response } from 'express';
import { PortalChatService, type PortalChatAsker } from '../../application/ai-governance/portal-chat/portal-chat.service';

type PortalChatRoute = (typeof routes)[keyof typeof routes];

@Controller()
export class PortalChatController {
  constructor(private readonly chat: PortalChatService) {}

  @StreamEndpoint(routes.askAsClient)
  @UseGuards(EventSessionGuard)
  askAsClient(@RouteBody(routes.askAsClient) body: AskPrismChatInput, @VerifiedEventActor() verified: PrismVerifiedEventActor, @Res() response: Response) {
    return this.stream(routes.askAsClient, { audience: 'client', verified }, body, response);
  }

  @StreamEndpoint(routes.askAsSupplier)
  @UseGuards(EventSessionGuard)
  askAsSupplier(@RouteBody(routes.askAsSupplier) body: AskPrismChatInput, @VerifiedEventActor() verified: PrismVerifiedEventActor, @Res() response: Response) {
    return this.stream(routes.askAsSupplier, { audience: 'supplier', verified }, body, response);
  }

  @StreamEndpoint(routes.askAsGuest)
  askAsGuest(
    @RouteParam(routes.askAsGuest, 'accessCode') accessCode: string,
    @RouteBody(routes.askAsGuest) body: AskPrismChatInput,
    @Req() request: Request,
    @Res() response: Response,
  ) {
    return this.stream(routes.askAsGuest, { audience: 'guest', accessCode, address: request.ip ?? '' }, body, response);
  }

  @StreamEndpoint(routes.askAsVisitor)
  askAsVisitor(@RouteBody(routes.askAsVisitor) body: AskPrismChatInput, @Req() request: Request, @Res() response: Response) {
    return this.stream(routes.askAsVisitor, { audience: 'public', address: request.ip ?? '' }, body, response);
  }

  private async stream(route: PortalChatRoute, asker: PortalChatAsker, body: AskPrismChatInput, response: Response) {
    const run = await this.chat.start(asker, body);
    await writeEventStream(route, response, async (send: (event: PortalChatStreamEvent) => void, signal) => {
      const answer = await run({ signal, onPreview: (program) => send({ type: 'preview', program }) });
      send({ type: 'answer', answer });
    });
  }
}
