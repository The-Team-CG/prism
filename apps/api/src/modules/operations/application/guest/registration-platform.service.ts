import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OpsRegistrationPlatform } from '@prisma/client';
import { PrismaService } from '@prism/kernel/database';
import { randomUUID } from 'node:crypto';
import { AuditActionType, AuditCategory, WorkflowCommandService } from '@prism/kernel/event-core';
import { AUDIT_WRITER, writeAudit, type AuditWriter } from '@prism/kernel/access-control';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type {
  CreateRegistrationPlatformInput,
  ImportHeadcountInput,
  PrismRegistrationPlatform,
  PrismRegistrationPlatformSetupConfirmationStatus,
  UpdateRegistrationPlatformInput,
  UpdateRegistrationPlatformSetupInput,
} from '@prism/types';
import type { RegistrationPlatformReader } from '../../contracts/registration-platform-reader.port';
import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import {
  OPERATIONS_EVENT_REFERENCE_READER,
  type OperationsEventReferenceReader,
} from '@prism/contexts/event-lifecycle/operations-reference';
import {
  REGISTRATION_SUPPLIER_REFERENCE_READER,
  type RegistrationSupplierReferenceReader,
} from '@prism/contexts/commercial/registration-supplier-reference';

@Injectable()
export class RegistrationPlatformService implements RegistrationPlatformReader {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    private readonly workflowCommandService: WorkflowCommandService,
    @Inject(OPERATIONS_EVENT_REFERENCE_READER) private readonly eventReferences: OperationsEventReferenceReader,
    @Inject(REGISTRATION_SUPPLIER_REFERENCE_READER) private readonly supplierReferences: RegistrationSupplierReferenceReader,
  ) {}

  async getByEventId(eventId: string): Promise<OpsRegistrationPlatform | null> {
    return this.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
  }

  async upsert(eventId: string, input: CreateRegistrationPlatformInput, actor: ResolvedEventOpsActor): Promise<OpsRegistrationPlatform> {
    const event = await this.eventReferences.findOperationsEvent(eventId);
    if (!event) throw new NotFoundException('Event not found');

    let existed = false;

    return this.workflowCommandService.execute<OpsRegistrationPlatform>({
      name: 'registration_platform_upsert',
      validateState: async () => {
        const current = await this.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
        existed = Boolean(current);
        await this.validateAssignedSupplier(
          eventId,
          input.supplierId !== undefined ? input.supplierId : current?.supplierId,
          undefined,
          input.supplierId !== undefined && input.supplierId !== current?.supplierId,
        );
        if (input.expectedPaxMin !== undefined && input.expectedPaxMax !== undefined && input.expectedPaxMin > input.expectedPaxMax) {
          throw new BadRequestException('Minimum expected headcount cannot exceed maximum');
        }
      },
      sideEffectMode: 'same_tx',
      validateStateInTransaction: async (transactionContext) => {
        const event = await this.eventReferences.findOperationsEvent(eventId, transactionContext);
        if (!event) throw new ConflictException('Event state changed; refresh before configuring registration');
        const current = await transactionContext.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
        existed = Boolean(current);
        await this.validateAssignedSupplier(
          eventId,
          input.supplierId !== undefined ? input.supplierId : current?.supplierId,
          transactionContext,
          input.supplierId !== undefined && input.supplierId !== current?.supplierId,
        );
        const min = input.expectedPaxMin ?? current?.expectedPaxMin ?? 0;
        const max = input.expectedPaxMax ?? current?.expectedPaxMax ?? 0;
        if (min > max) throw new BadRequestException('Minimum expected headcount cannot exceed maximum');
      },
      write: async (transactionContext) => {
        const db = this.transaction(transactionContext).prisma;
        if (existed) {
          return db.opsRegistrationPlatform.update({
            where: { eventId },
            data: {
              platformType: input.platformType,
              ...(input.supplierId !== undefined && { supplierId: input.supplierId }),
              ...(input.expectedPaxMin !== undefined && { expectedPaxMin: input.expectedPaxMin }),
              ...(input.expectedPaxMax !== undefined && { expectedPaxMax: input.expectedPaxMax }),
              ...(input.setupNotes !== undefined && { setupNotes: input.setupNotes }),
            },
          });
        }
        return db.opsRegistrationPlatform.create({
          data: {
            id: `reg_${randomUUID()}`,
            eventId,
            platformType: input.platformType,
            supplierId: input.supplierId ?? null,
            expectedPaxMin: input.expectedPaxMin ?? 0,
            expectedPaxMax: input.expectedPaxMax ?? 0,
            setupNotes: input.setupNotes ?? '',
          },
        });
      },
      sideEffects: async (platform, transactionContext) => {
        await writeAudit(this.auditWriter, eventId, actor.name, `Registration platform configured: ${input.platformType}`, {
          actorRole: actor.role,
          category: AuditCategory.Events,
          actionType: existed ? AuditActionType.Update : AuditActionType.Create,
          affectedType: 'registration_platform',
          affectedId: platform.id,
          affectedLabel: input.platformType,
          metadata: { platformType: input.platformType, supplierId: input.supplierId },
        }, transactionContext);
      },
    });
  }

  async update(eventId: string, input: UpdateRegistrationPlatformInput, actor: ResolvedEventOpsActor): Promise<OpsRegistrationPlatform> {
    const existing = await this.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
    if (!existing) throw new NotFoundException('Registration platform not configured for this event');

    return this.workflowCommandService.execute<OpsRegistrationPlatform>({
      name: 'registration_platform_update',
      sideEffectMode: 'same_tx',
      validateState: async () => {
        const event = await this.eventReferences.findOperationsEvent(eventId);
        if (!event) throw new NotFoundException('Event not found');
        await this.validateAssignedSupplier(
          eventId,
          input.supplierId !== undefined ? input.supplierId : existing.supplierId,
          undefined,
          input.supplierId !== undefined && input.supplierId !== existing.supplierId,
        );
        const effectiveMin = input.expectedPaxMin ?? existing.expectedPaxMin;
        const effectiveMax = input.expectedPaxMax ?? existing.expectedPaxMax;
        if (effectiveMin > effectiveMax) {
          throw new BadRequestException('Minimum expected headcount cannot exceed maximum');
        }
        if (input.status && !isAllowedTransition(existing.status, input.status)) {
          throw new BadRequestException(`Invalid registration platform transition: ${existing.status} to ${input.status}`);
        }
        if (input.status === 'live' && !(input.supplierId ?? existing.supplierId)) {
          throw new BadRequestException('A selected Registration & Kiosks supplier is required before going live');
        }
      },
      validateStateInTransaction: async (transactionContext) => {
        const event = await this.eventReferences.findOperationsEvent(eventId, transactionContext);
        if (!event) throw new ConflictException('Event state changed; retry the command');
        const current = await transactionContext.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
        if (!current || current.status !== existing.status) throw new ConflictException('Registration platform changed; retry the command');
        await this.validateAssignedSupplier(
          eventId,
          input.supplierId !== undefined ? input.supplierId : current.supplierId,
          transactionContext,
          input.supplierId !== undefined && input.supplierId !== current.supplierId,
        );
        const min = input.expectedPaxMin ?? current.expectedPaxMin;
        const max = input.expectedPaxMax ?? current.expectedPaxMax;
        if (min > max) throw new BadRequestException('Minimum expected headcount cannot exceed maximum');
      },
      write: (transactionContext) => {
        const db = this.transaction(transactionContext).prisma;
        const data = {
          ...(input.platformType !== undefined && { platformType: input.platformType }),
          ...(input.supplierId !== undefined && { supplierId: input.supplierId }),
          ...(input.expectedPaxMin !== undefined && { expectedPaxMin: input.expectedPaxMin }),
          ...(input.expectedPaxMax !== undefined && { expectedPaxMax: input.expectedPaxMax }),
          ...(input.status !== undefined && {
            status: input.status,
            ...(input.status === 'live' && !existing.setupConfirmedAt && { setupConfirmedAt: new Date() }),
          }),
          ...(input.setupNotes !== undefined && { setupNotes: input.setupNotes }),
        };
        return db.opsRegistrationPlatform.updateMany({ where: { eventId, status: existing.status }, data }).then(async (result: { count: number }) => {
          if (result.count !== 1) throw new ConflictException('Registration platform changed; retry the command');
          const updated = await db.opsRegistrationPlatform.findUnique({ where: { eventId } });
          if (!updated) throw new NotFoundException('Registration platform not found after update');
          return updated;
        });
      },
      sideEffects: async (platform, transactionContext) => {
        await writeAudit(this.auditWriter, eventId, actor.name, `Registration platform updated: ${platform.platformType}`, {
          actorRole: actor.role,
          category: AuditCategory.Events,
          actionType: AuditActionType.Update,
          affectedType: 'registration_platform',
          affectedId: platform.id,
          affectedLabel: platform.platformType,
          metadata: input,
        }, transactionContext);
      },
    });
  }

  /** PMCM tracks the Registration & Kiosks supplier's setup sub-ticket: not_requested → requested → confirmed. */
  async updateSetupConfirmation(eventId: string, input: UpdateRegistrationPlatformSetupInput, actor: ResolvedEventOpsActor): Promise<OpsRegistrationPlatform> {
    const existing = await this.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
    if (!existing) throw new NotFoundException('Registration platform not configured for this event');
    if (existing.status === 'closed') throw new BadRequestException('Platform setup cannot change after the registration platform is closed');
    const from = input.action === 'request' ? 'not_requested' : 'requested';
    const to = input.action === 'request' ? 'requested' : 'confirmed';
    if (deriveSetupConfirmationStatus(existing) !== from) {
      throw new BadRequestException(`Invalid platform setup transition: ${deriveSetupConfirmationStatus(existing)} to ${to}`);
    }
    const now = new Date();

    return this.workflowCommandService.execute<OpsRegistrationPlatform>({
      name: 'registration_platform_setup_confirmation',
      sideEffectMode: 'same_tx',
      validateState: async () => {
        const event = await this.eventReferences.findOperationsEvent(eventId);
        if (!event) throw new NotFoundException('Event not found');
      },
      validateStateInTransaction: async (transactionContext) => {
        const current = await transactionContext.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
        if (!current || deriveSetupConfirmationStatus(current) !== from || current.status !== existing.status) {
          throw new ConflictException('Registration platform changed; retry the command');
        }
      },
      write: (transactionContext) => {
        const db = this.transaction(transactionContext).prisma;
        // The status is derived from the two timestamps, so the guarded write matches the timestamp state it expects.
        const guard = input.action === 'request'
          ? { eventId, setupRequestedAt: null, setupConfirmedAt: null }
          : { eventId, setupRequestedAt: { not: null }, setupConfirmedAt: null };
        return db.opsRegistrationPlatform.updateMany({
          where: guard,
          data: input.action === 'request' ? { setupRequestedAt: now } : { setupConfirmedAt: now },
        }).then(async (result: { count: number }) => {
          if (result.count !== 1) throw new ConflictException('Registration platform changed; retry the command');
          const updated = await db.opsRegistrationPlatform.findUnique({ where: { eventId } });
          if (!updated) throw new NotFoundException('Registration platform not found after update');
          return updated;
        });
      },
      sideEffects: async (platform, transactionContext) => {
        await writeAudit(this.auditWriter, eventId, actor.name, `Registration platform setup ${input.action === 'request' ? 'requested' : 'confirmed'}`, {
          actorRole: actor.role,
          category: AuditCategory.Events,
          actionType: AuditActionType.Update,
          affectedType: 'registration_platform',
          affectedId: platform.id,
          affectedLabel: platform.platformType,
          metadata: { setupConfirmationStatus: to, action: input.action },
        }, transactionContext);
      },
    });
  }

  async importHeadcount(eventId: string, input: ImportHeadcountInput, actor: ResolvedEventOpsActor): Promise<OpsRegistrationPlatform> {
    const [existing, event] = await Promise.all([
      this.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } }),
      this.eventReferences.findOperationsEvent(eventId),
    ]);
    if (!existing) throw new NotFoundException('Registration platform not configured for this event');
    if (!event) throw new NotFoundException('Event not found');
    if (existing.status !== 'closed') {
      throw new BadRequestException('Import headcount after the registration platform is closed');
    }
    if (!event.actualEndedAt) {
      throw new BadRequestException('Import headcount after the actual event end is recorded');
    }

    return this.workflowCommandService.execute<OpsRegistrationPlatform>({
      name: 'registration_headcount_import',
      sideEffectMode: 'same_tx',
      validateState: async () => {
        if (input.importedHeadcount < 0) throw new BadRequestException('Headcount must be non-negative');
      },
      validateStateInTransaction: async (context) => {
        const currentEvent = await this.eventReferences.findOperationsEvent(eventId, context);
        const current = await context.prisma.opsRegistrationPlatform.findUnique({ where: { eventId } });
        if (!current || current.status !== 'closed' || !currentEvent?.actualEndedAt) throw new ConflictException('Platform or event state changed; refresh before importing');
        await this.validateAssignedSupplier(eventId, current.supplierId, context);
      },
      write: (context) =>
        this.transaction(context).prisma.opsRegistrationPlatform.update({
          where: { eventId },
          data: {
            headcountSource: input.headcountSource,
            importedHeadcount: input.importedHeadcount,
            importedFileName: input.importedFileName ?? null,
            importedAt: new Date(),
          },
        }),
      sideEffects: async (platform, transactionContext) => {
        await writeAudit(this.auditWriter, eventId, actor.name, `Headcount imported: ${input.importedHeadcount} guests from ${input.headcountSource}`, {
          actorRole: actor.role,
          category: AuditCategory.Events,
          actionType: AuditActionType.Update,
          affectedType: 'registration_platform',
          affectedId: platform.id,
          affectedLabel: input.headcountSource,
          metadata: { importedHeadcount: input.importedHeadcount, source: input.headcountSource },
        }, transactionContext);
      },
    });
  }

  private transaction(context?: PrismTransactionContext): PrismTransactionContext {
    if (!context) throw new ConflictException('Transactional registration context is unavailable');
    return context;
  }

  private async validateAssignedSupplier(
    eventId: string,
    supplierId?: string | null,
    transaction?: PrismTransactionContext,
    requireActiveCategory = false,
  ): Promise<void> {
    if (!supplierId) throw new BadRequestException('A selected Registration & Kiosks supplier is required');
    const supplier = await this.supplierReferences.findRegistrationSupplier(eventId, supplierId, transaction);
    if (!supplier || !supplier.registrationCategory) {
      throw new BadRequestException('Supplier must belong to the Registration & Kiosks category');
    }
    if (requireActiveCategory && !supplier.categoryActive) {
      throw new BadRequestException('Supplier must belong to an active Registration & Kiosks category');
    }
    if (!supplier.selectedForEvent) {
      throw new BadRequestException('Supplier must be selected for Registration & Kiosks on this event');
    }
  }

  mapRegistrationPlatform(platform: OpsRegistrationPlatform): PrismRegistrationPlatform {
    return {
      id: platform.id,
      eventId: platform.eventId,
      platformType: platform.platformType as PrismRegistrationPlatform["platformType"],
      supplierId: platform.supplierId,
      expectedPaxMin: platform.expectedPaxMin,
      expectedPaxMax: platform.expectedPaxMax,
      status: platform.status as PrismRegistrationPlatform["status"],
      setupConfirmationStatus: deriveSetupConfirmationStatus(platform),
      setupRequestedAt: platform.setupRequestedAt?.toISOString() ?? null,
      setupConfirmedAt: platform.setupConfirmedAt?.toISOString() ?? null,
      setupNotes: platform.setupNotes,
      headcountSource: platform.headcountSource,
      importedHeadcount: platform.importedHeadcount,
      importedAt: platform.importedAt?.toISOString() ?? null,
      importedFileName: platform.importedFileName,
      createdAt: platform.createdAt.toISOString(),
      updatedAt: platform.updatedAt.toISOString(),
    };
  }
}

/** Single source of truth for setup confirmation: confirmed is setupConfirmedAt; requested is setupRequestedAt without it. */
export function deriveSetupConfirmationStatus(platform: { setupRequestedAt: Date | null; setupConfirmedAt: Date | null }): PrismRegistrationPlatformSetupConfirmationStatus {
  if (platform.setupConfirmedAt) return 'confirmed';
  if (platform.setupRequestedAt) return 'requested';
  return 'not_requested';
}

const ALLOWED_TRANSITIONS: Record<string, readonly string[]> = {
  not_started: ['not_started', 'configuring'],
  configuring: ['configuring', 'live'],
  live: ['live', 'closed'],
  closed: ['closed'],
};

function isAllowedTransition(current: string, next: string): boolean {
  return ALLOWED_TRANSITIONS[current]?.includes(next) ?? false;
}
