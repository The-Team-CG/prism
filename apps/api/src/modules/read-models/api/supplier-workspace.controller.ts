import { Controller, Get, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { mapSupplierQuoteForSupplier, mapSupplierQuoteRequestForSupplier } from '@prism/contexts/commercial';
import { OpsUserRole } from '@prism/kernel/event-core';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import type { PrismVerifiedEventActor } from '@prism/types';
import { createSupplierWorkspaceMappers } from '../application/mappers/event-read-model.mappers';
import { EventReadModelsService } from '../application/services/event-read-models.service';

@Controller('supplier')
export class OpsSupplierWorkspaceReadsController {
  constructor(
    private readonly eventReadModelsService: EventReadModelsService,
    private readonly eventAccessPolicyService: EventAccessPolicyService,
  ) {}

  @Get('workspace')
  @UseGuards(EventSessionGuard)
  async getSupplierWorkspace(@VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    await this.eventAccessPolicyService.requireActorRole(
      actor,
      [OpsUserRole.Supplier, OpsUserRole.PmcmAdmin],
      'supplier workspace',
    );
    return this.eventReadModelsService.supplierWorkspace(
      actor,
      createSupplierWorkspaceMappers({
        mapSupplierQuoteRequest: mapSupplierQuoteRequestForSupplier,
        mapSupplierQuoteForSupplier,
      }),
    );
  }

  @Get('readiness-board')
  @UseGuards(EventSessionGuard)
  async readinessBoard(@VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    await this.eventAccessPolicyService.requireActorRole(
      actor,
      [OpsUserRole.Supplier, OpsUserRole.PmcmAdmin],
      'supplier readiness board',
    );
    return this.eventReadModelsService.supplierReadinessBoard(actor);
  }
}
