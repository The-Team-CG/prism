import { Controller, Get, Param, Req, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { postEventAddendumRoutes as routes, type PrepareAddendumInput, type PrismVerifiedEventActor, type SignAddendumInput } from '@prism/types';
import { PostEventAddendumService } from '../../application/billing/post-event-addendum.service';

/** UAT CON-4: the post-event addendum. Routes come from `postEventAddendumRoutes` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class PostEventAddendumController {
  constructor(private readonly addenda: PostEventAddendumService, private readonly access: EventAccessPolicyService) {}

  @Endpoint(routes.list)
  list(@RouteParam(routes.list, 'eventId') eventId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.addenda.list(eventId, this.access.resolveActor({}, verified));
  }

  @Get('events/:eventId/post-event-addenda/:addendumId/pdf')
  async pdf(@Param('eventId') eventId: string, @Param('addendumId') addendumId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    const { fileName, pdf } = await this.addenda.pdf(eventId, addendumId, this.access.resolveActor({}, verified));
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: `attachment; filename="${fileName}"` });
  }

  @Endpoint(routes.prepare)
  prepare(
    @RouteParam(routes.prepare, 'eventId') eventId: string,
    @RouteBody(routes.prepare) input: PrepareAddendumInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.addenda.prepare(eventId, input, this.access.resolveActor({}, verified));
  }

  @Endpoint(routes.sign)
  sign(
    @RouteParam(routes.sign, 'eventId') eventId: string,
    @RouteParam(routes.sign, 'addendumId') addendumId: string,
    @RouteBody(routes.sign) input: SignAddendumInput,
    @Req() request: Request,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.addenda.sign(eventId, addendumId, input, this.access.resolveActor({}, verified), { ip: request.ip, userAgent: request.get('user-agent') ?? undefined });
  }
}
