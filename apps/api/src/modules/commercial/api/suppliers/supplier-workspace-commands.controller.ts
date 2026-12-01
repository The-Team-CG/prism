import { Body, Controller, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { zodBody } from '@prism/kernel/shared';
import {
  confirmSupplierReadinessSchema,
  supplierWithdrawalSchema,
  type ConfirmSupplierReadinessInput,
  type PrismVerifiedEventActor,
  type SupplierWithdrawalInput,
} from '@prism/types';
import { omitPmcmReviewFields } from '../../application/quotes/supplier-quote.mappers';
import { SupplierNetworkWorkflowService } from '../../application/suppliers/supplier-network-workflow.service';

@Controller('supplier')
export class OpsSupplierWorkspaceCommandsController {
  constructor(
    private readonly supplierNetworkWorkflowService: SupplierNetworkWorkflowService,
    private readonly eventAccessPolicyService: EventAccessPolicyService,
  ) {}

  @Patch('quote-requests/:requestId/assignment/confirm')
  @UseGuards(EventSessionGuard)
  async confirmAssignment(
    @Param('requestId') requestId: string,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    return this.supplierNetworkWorkflowService.confirmSupplierAssignment(requestId, actor);
  }

  /** UAT 8.9: the supplier withdraws from their own booking with a required reason, and may refer a replacement. */
  @Patch('quote-requests/:requestId/withdraw')
  @UseGuards(EventSessionGuard)
  async withdraw(
    @Param('requestId') requestId: string,
    @Body(zodBody(supplierWithdrawalSchema)) dto: SupplierWithdrawalInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    const withdrawn = await this.supplierNetworkWorkflowService.withdrawSupplier(requestId, dto.reason, actor, undefined, dto.referral);
    return omitPmcmReviewFields(withdrawn);
  }

  @Patch('quote-requests/:requestId/readiness/confirm')
  @UseGuards(EventSessionGuard)
  async confirmReadiness(
    @Param('requestId') requestId: string,
    @Body(zodBody(confirmSupplierReadinessSchema)) dto: ConfirmSupplierReadinessInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveActor({}, verifiedActor);
    return this.supplierNetworkWorkflowService.confirmSupplierReadiness(requestId, dto, actor);
  }
}
