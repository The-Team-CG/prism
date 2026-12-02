import { Controller, Get, Req, StreamableFile, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { conformeRoutes as routes, type PrepareConformeInput, type PrismVerifiedEventActor, type SignConformeExecutionInput } from '@prism/types';
import { ConformeSigningService } from '../../application/onboarding/conforme-signing.service';

/** The conforme: PMCM prepares and signs it, the client signs it. Routes come from `conformeRoutes` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class ConformeSigningController {
  constructor(private readonly conformeSigning: ConformeSigningService) {}

  @Endpoint(routes.draft)
  draft(@RouteParam(routes.draft, 'inquiryId') inquiryId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.conformeSigning.draft(inquiryId, actor);
  }

  @Endpoint(routes.prepare)
  prepare(
    @RouteParam(routes.prepare, 'inquiryId') inquiryId: string,
    @RouteBody(routes.prepare) input: PrepareConformeInput,
    @VerifiedEventActor() actor: PrismVerifiedEventActor,
  ) {
    return this.conformeSigning.prepare(inquiryId, input, actor);
  }

  @Endpoint(routes.myApproval)
  myApproval(@VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.conformeSigning.myApproval(actor);
  }

  @Endpoint(routes.latest)
  latestForPmcm(@RouteParam(routes.latest, 'inquiryId') inquiryId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.conformeSigning.latestForPmcm(inquiryId, actor);
  }

  @Get('inquiries/:inquiryId/conforme-executions/latest/pdf')
  async latestPdfForPmcm(@RouteParam(routes.latest, 'inquiryId') inquiryId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.file(await this.conformeSigning.pdfForPmcm(inquiryId, actor));
  }

  @Endpoint(routes.current)
  currentForClient(@VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.conformeSigning.currentForClient(actor);
  }

  @Endpoint(routes.forEvent)
  forClientEvent(@RouteParam(routes.forEvent, 'eventId') eventId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.conformeSigning.forClientEvent(eventId, actor);
  }

  @Get('client/events/:eventId/conforme-execution/pdf')
  async pdfForClientEvent(@RouteParam(routes.forEvent, 'eventId') eventId: string, @VerifiedEventActor() actor: PrismVerifiedEventActor) {
    return this.file(await this.conformeSigning.pdfForClientEvent(eventId, actor));
  }

  @Endpoint(routes.sign)
  signForClient(
    @RouteBody(routes.sign) input: SignConformeExecutionInput,
    @Req() request: Request,
    @VerifiedEventActor() actor: PrismVerifiedEventActor,
  ) {
    return this.conformeSigning.signForClient(input, actor, { ip: request.ip, userAgent: request.get('user-agent') ?? undefined });
  }

  private file({ fileName, pdf }: { fileName: string; pdf: Buffer }) {
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: `attachment; filename="${fileName}"` });
  }
}
