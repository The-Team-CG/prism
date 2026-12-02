import { Body, Controller, Get, Inject, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { EventAccessPolicyService, resolveFileEventScope } from '@prism/kernel/access-control';
import { EventSessionGuard, VerifiedEventActor } from '@prism/kernel/event-session';
import { Endpoint, RouteParam, zodBody } from '@prism/kernel/shared';
import {
  applyFileRequirementTemplateSchema,
  createFileRequirementSchema,
  fileRequestRoutes,
  type ApplyFileRequirementTemplateInput,
  bindFileRequirementUploadSchema,
  fileRequirementKeySchema,
  updateFileRequirementSchema,
  reviewRequirementFileSchema,
  type UpsertFileRequirementTemplateInput,
  upsertFileRequirementTemplateSchema,
  type CreateFileRequirementInput,
  type PrismVerifiedEventActor,
  type UpdateFileRequirementInput,
} from '@prism/types';
import { FileRequirementsMatrixService } from '../../application/files/file-requirements-matrix.service';
import { FILE_REQUIREMENT_COMMANDS } from '../../contracts/file-ops.tokens';
import type { FileRequirementCommands } from '../../contracts/file-requirement-commands.port';
import { scopeFileRequirementItemsForActor, visibleFileRequirementItems } from '../../domain/file-requirement-matrix.policy';

@Controller('events')
export class OpsEventFileRequirementsController {
  constructor(
    private readonly fileRequirementsMatrixService: FileRequirementsMatrixService,
    private readonly eventAccessPolicyService: EventAccessPolicyService,
    @Inject(FILE_REQUIREMENT_COMMANDS) private readonly fileRequirementCommands: FileRequirementCommands,
  ) {}

  @Get(':eventId/file-requirements')
  @UseGuards(EventSessionGuard)
  async fileRequirements(@Param('eventId') eventId: string, @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor);
    const event = await this.fileRequirementsMatrixService.requireEvent(eventId);
    const scoped = resolveFileEventScope(actor, event);
    await this.eventAccessPolicyService.requireCanReadEvent(scoped.actor, event, 'file requirements matrix', scoped.scope);

    // The matrix is built for this actor's audience, so ids and counts never exceed what it may download.
    const matrix = await this.fileRequirementsMatrixService.buildForEvent(eventId, undefined, undefined, { role: scoped.actor.role, supplierId: scoped.actor.supplierId });
    const items = scopeFileRequirementItemsForActor(visibleFileRequirementItems(matrix.items, actor.role), scoped.actor);
    const privileged = actor.role === 'pmcm-admin' || actor.role === 'system';
    const billingWithheld = !privileged && items.some((item) => item.key === 'billing_statement') && !(await this.fileRequirementsMatrixService.hasSentBillingStatement(eventId));
    return { ...matrix, items: billingWithheld ? items.filter((item) => item.key !== 'billing_statement') : items };
  }

  @Post(':eventId/file-requirements')
  @UseGuards(EventSessionGuard)
  createFileRequirement(
    @Param('eventId') eventId: string,
    @Body(zodBody(createFileRequirementSchema)) input: CreateFileRequirementInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor);
    return this.fileRequirementCommands.createRequirement(eventId, input, actor);
  }

  @Patch(':eventId/file-requirements/:key')
  @UseGuards(EventSessionGuard)
  updateFileRequirement(
    @Param('eventId') eventId: string,
    @Param('key') key: string,
    @Body(zodBody(updateFileRequirementSchema)) input: UpdateFileRequirementInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor);
    const parsedKey = fileRequirementKeySchema.safeParse(key);
    if (!parsedKey.success) throw new NotFoundException('File requirement not found');
    return this.fileRequirementCommands.updateRequirement(eventId, parsedKey.data, input, actor);
  }

  @Post(':eventId/file-requirements/reminders')
  @UseGuards(EventSessionGuard)
  sendFileRequirementReminders(@Param('eventId') eventId: string, @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    const actor = this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor);
    return this.fileRequirementCommands.sendReminders(eventId, actor);
  }

  @Post(':eventId/file-requirements/apply-template')
  @UseGuards(EventSessionGuard)
  applyFileRequirementTemplate(
    @Param('eventId') eventId: string,
    @Body(zodBody(applyFileRequirementTemplateSchema)) input: ApplyFileRequirementTemplateInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor);
    return this.fileRequirementCommands.applyRequirementTemplate(eventId, actor, input ?? {});
  }

  @Post(':eventId/file-requirements/:key/upload')
  @UseGuards(EventSessionGuard)
  bindFileRequirementUpload(
    @Param('eventId') eventId: string,
    @Param('key') key: string,
    @Body(zodBody(bindFileRequirementUploadSchema)) input: import('@prism/types').BindFileRequirementUploadInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const actor = this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor);
    const parsedKey = fileRequirementKeySchema.safeParse(key);
    if (!parsedKey.success) throw new NotFoundException('File requirement not found');
    return this.fileRequirementCommands.bindRequirementUpload(eventId, parsedKey.data, input, actor);
  }

  @Post(':eventId/file-requirements/:key/review')
  @UseGuards(EventSessionGuard)
  reviewRequirementFile(
    @Param('eventId') eventId: string,
    @Param('key') key: string,
    @Body(zodBody(reviewRequirementFileSchema)) input: import('@prism/types').ReviewRequirementFileInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    const parsedKey = fileRequirementKeySchema.safeParse(key);
    if (!parsedKey.success) throw new NotFoundException('File requirement not found');
    return this.fileRequirementCommands.reviewRequirementFile(eventId, parsedKey.data, input, this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor));
  }
}

@Controller('file-requirement-templates')
export class FileRequirementTemplatesController {
  constructor(@Inject(FILE_REQUIREMENT_COMMANDS) private readonly fileRequirementCommands: FileRequirementCommands,
    private readonly eventAccessPolicyService: EventAccessPolicyService) {}

  @Get()
  @UseGuards(EventSessionGuard)
  list(@VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    return this.fileRequirementCommands.listRequirementTemplates(this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor));
  }

  @Post()
  @UseGuards(EventSessionGuard)
  upsert(@Body(zodBody(upsertFileRequirementTemplateSchema)) input: UpsertFileRequirementTemplateInput,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor) {
    return this.fileRequirementCommands.upsertRequirementTemplate(input, this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor));
  }
}

/** A file PMCM asked for: taken back, or chased with a reminder. Routes come from `fileRequestRoutes` (ADR-0011). */
@Controller()
@UseGuards(EventSessionGuard)
export class FileRequestsController {
  constructor(
    @Inject(FILE_REQUIREMENT_COMMANDS) private readonly fileRequirementCommands: FileRequirementCommands,
    private readonly eventAccessPolicyService: EventAccessPolicyService,
  ) {}

  @Endpoint(fileRequestRoutes.remove)
  remove(
    @RouteParam(fileRequestRoutes.remove, 'eventId') eventId: string,
    @RouteParam(fileRequestRoutes.remove, 'key') key: string,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    return this.fileRequirementCommands.removeRequirement(eventId, requestKey(key), this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor));
  }

  @Endpoint(fileRequestRoutes.remind)
  remind(
    @RouteParam(fileRequestRoutes.remind, 'eventId') eventId: string,
    @RouteParam(fileRequestRoutes.remind, 'key') key: string,
    @VerifiedEventActor() verifiedActor: PrismVerifiedEventActor,
  ) {
    return this.fileRequirementCommands.remindRequest(eventId, requestKey(key), this.eventAccessPolicyService.resolveEventScopedActor(verifiedActor));
  }
}

function requestKey(key: string) {
  const parsed = fileRequirementKeySchema.safeParse(key);
  if (!parsed.success) throw new NotFoundException('File request not found');
  return parsed.data;
}
