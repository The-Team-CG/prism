import { Controller, Get, Param, StreamableFile, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteBody, RouteParam } from '@prism/kernel/shared';
import { supplierQuoteRequestRoutes as routes, type PrismVerifiedEventActor, type SubmitSupplierQuoteInput } from '@prism/types';
import { CommercialWorkflowService } from '../../application/quotes/commercial-workflow.service';
import { SupplierNetworkWorkflowService } from '../../application/suppliers/supplier-network-workflow.service';

function attachmentDisposition(fileName: string) {
  const fallback = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(fileName).replace(/'/g, '%27')}`;
}

@Controller()
@UseGuards(EventSessionGuard)
export class SupplierQuoteRequestsController {
  constructor(
    private readonly commercial: CommercialWorkflowService,
    private readonly suppliers: SupplierNetworkWorkflowService,
    private readonly access: EventAccessPolicyService,
  ) {}

  private ownRequest(requestId: string, verified: PrismVerifiedEventActor) {
    return this.suppliers.requireOwnQuoteRequest(requestId, this.access.resolveActor({}, verified));
  }

  @Endpoint(routes.submitQuote)
  async submitQuote(
    @RouteParam(routes.submitQuote, 'requestId') requestId: string,
    @RouteBody(routes.submitQuote) body: SubmitSupplierQuoteInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    await this.ownRequest(requestId, verified);
    return { quoteId: (await this.commercial.submitSupplierQuote(requestId, body)).id };
  }

  @Endpoint(routes.reviseQuote)
  async reviseQuote(
    @RouteParam(routes.reviseQuote, 'requestId') requestId: string,
    @RouteBody(routes.reviseQuote) body: SubmitSupplierQuoteInput,
    @VerifiedEventActor() verified: PrismVerifiedEventActor,
  ) {
    await this.ownRequest(requestId, verified);
    return { quoteId: (await this.commercial.reviseSupplierQuote(requestId, body)).id };
  }

  @Endpoint(routes.files)
  async files(@RouteParam(routes.files, 'requestId') requestId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return { files: await this.commercial.quoteRequestFiles(await this.ownRequest(requestId, verified)) };
  }

  @Endpoint(routes.versions)
  async versions(@RouteParam(routes.versions, 'requestId') requestId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    return this.commercial.supplierQuoteVersions(await this.ownRequest(requestId, verified));
  }

  @Get('supplier/quote-requests/:requestId/files/:fileId')
  async downloadFile(@Param('requestId') requestId: string, @Param('fileId') fileId: string, @VerifiedEventActor() verified: PrismVerifiedEventActor) {
    const { file, bytes } = await this.commercial.readQuoteRequestFile(await this.ownRequest(requestId, verified), fileId);
    return new StreamableFile(Buffer.from(bytes), { type: file.contentType, disposition: attachmentDisposition(file.fileName), length: bytes.byteLength });
  }
}
