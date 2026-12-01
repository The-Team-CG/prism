import { Controller, Get, Param, Req, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { addendumConformeRoutes as routes, type PrepareAddendumInput, type PrismVerifiedEventActor, type SignAddendumInput } from '@prism/types';
import { AddendumConformeService } from '../../application/change/addendum-conforme.service';

/** An addendum's conforme: PMCM signs and sends it, the client signs it. Routes come from `addendumConformeRoutes` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class AddendumConformeController {
  constructor(private readonly service: AddendumConformeService, private readonly access: EventAccessPolicyService) {}

  @Endpoint(routes.prepare)
  prepare(
    @RouteParam(routes.prepare, 'eventId') eventId: string,
    @RouteParam(routes.prepare, 'addendumId') addendumId: string,
    @RouteBody(routes.prepare) input: PrepareAddendumInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.service.requestExecution(eventId, addendumId, input, this.access.resolveActor({}, verified));
  }

  @Get('events/:eventId/addenda/:addendumId/conforme-execution/pdf')
  async pdf(@Param('eventId') eventId: string, @Param('addendumId') addendumId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    const { fileName, pdf } = await this.service.pdf(eventId, addendumId, this.access.resolveActor({}, verified));
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: `attachment; filename="${fileName}"` });
  }

  @Endpoint(routes.sign)
  sign(
    @RouteParam(routes.sign, 'eventId') eventId: string,
    @RouteParam(routes.sign, 'addendumId') addendumId: string,
    @RouteBody(routes.sign) input: SignAddendumInput,
    @Req() request: Request,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    return this.service.signAsClient(eventId, addendumId, input, this.access.resolveActor({}, verified), { ip: request.ip, userAgent: request.get('user-agent') ?? undefined });
  }
}
