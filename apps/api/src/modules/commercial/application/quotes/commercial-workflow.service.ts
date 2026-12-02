import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { OpsSupplier, OpsSupplierCategory, OpsSupplierQuote, OpsSupplierQuoteRequest, Prisma } from '@prisma/client';
import { PrismaService } from '@prism/kernel/database';
import { PRISM_PORTAL_URLS, type PrismPortalUrls } from '@prism/kernel/shared';
import { toPrismaJson } from '@prism/kernel/database';
import { randomUUID } from 'node:crypto';
import { AuditActionType, AuditCategory, OpsUserRole, SupplierQuoteRequestStatus, SupplierQuoteStatus, WorkflowCommandService, isOpsConstantValue } from '@prism/kernel/event-core';
import { buildSupplierAssignmentNotice } from '../../domain/supplier-assignment-notice';
import { NOTIFICATION_OUTBOX_WRITER, QUOTE_REQUEST_FILE_STORE, type NotificationOutboxWriter, type QuoteRequestFile, type QuoteRequestFileStore, writeNotification } from '@prism/contexts/platform-ops';
import { AUDIT_WRITER, type AuditWriter, writeAudit } from '@prism/kernel/access-control';
import { ACCOUNT_CONTACT_READ_MODEL, type AccountContactReadModel } from '@prism/contexts/read-models/account-contacts';
import { ACCOUNT_PROVISIONING, type AccountProvisioningPort } from '@prism/contexts/identity-access/account-invitation-reference';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import {
  isSupplierQuoteLocked,
  isSupplierQuoteRequestClosed,
  manilaCalendarDate,
  quoteDeadlineInstant,
  resolveQuoteRequestStatus,
} from '../../domain/supplier-quote-request.policy';
import {
  manilaDayEnd,
  supplierQuoteWindow,
  type AddSupplierQuoteInput,
  type AskQuoteRevisionInput,
  type PrismSupplierQuoteVersion,
  type RequestSupplierQuotesInput,
  type SubmitSupplierQuoteInput,
  type SupplierAvailabilityInput,
} from '@prism/types';
import type { CommercialWorkflowCommands } from '../../contracts/commercial-workflow-commands.port';
import { QUOTE_SUPPLIER_RESOLVER } from '../../contracts/commercial-ops.tokens';
import type { QuoteSupplierResolver } from '../../contracts/quote-supplier-resolver.port';
import { mapQuoteVersion, mapQuoteVersionForSupplier, mapSupplierQuote, mapSupplierQuoteForSupplier, mapSupplierQuoteRequest } from './supplier-quote.mappers';

type SelectSupplierQuoteResult = {
  quote: OpsSupplierQuote;
  selectedNow: boolean;
  notSelected: Array<Pick<OpsSupplierQuote, 'id' | 'supplierId' | 'supplierName'>>;
};

function parseDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new BadRequestException('Invalid date');
  return parsed;
}

/** The request inside the supplier portal: the supplier's requests page opened on this one. */
function supplierPortalRequestLink(portal: string, requestId: string) {
  return `${portal}/dashboard/requests#supplier-work-${encodeURIComponent(requestId)}`;
}

/**
 * The quote request notice; its first sentence is the email's heading. Every supplier quotes in the supplier portal, so
 * the link is always the request there. A supplier who has not set up their account yet was just sent the invitation.
 */
export function quoteRequestNotice(input: { category: string; link: string; invited: boolean; fileCount: number }) {
  const files = input.fileCount ? ` PMCM attached ${input.fileCount === 1 ? 'a file' : `${input.fileCount} files`} for you.` : '';
  const open = input.invited
    ? 'First set up your supplier portal account from the invitation P.R.I.S.M just sent you, then open the request'
    : 'Open it in your supplier portal';
  return `PMCM requested a ${input.category} quote from you.${files} ${open}: ${input.link}`;
}

function normalizedInclusions(value: unknown): string[] {
  return Array.isArray(value) ? value.map((item) => String(item).trim()) : [];
}

/**
 * True when a resend carries the same normalized content as the supplier's current quote. A submit (POST) treats
 * omitted fields as empty; a revise (PATCH) treats omitted fields as unchanged.
 */
function isIdenticalQuoteResend(
  requestedMode: 'submit' | 'revise',
  quote: OpsSupplierQuote,
  input: Partial<SubmitSupplierQuoteInput>,
): boolean {
  const omitted = requestedMode === 'submit';
  const sameText = (current: string | null, next: string | undefined) =>
    (current ?? '').trim() === (next === undefined ? (omitted ? '' : (current ?? '').trim()) : next.trim());
  const nextInclusions = input.inclusions === undefined
    ? (omitted ? [] : normalizedInclusions(quote.inclusions))
    : normalizedInclusions(input.inclusions);
  const currentInclusions = normalizedInclusions(quote.inclusions);
  return (
    (input.amount === undefined ? !omitted : input.amount === quote.amount) &&
    sameText(quote.paymentTerms, input.paymentTerms) &&
    sameText(quote.notes, input.notes) &&
    nextInclusions.length === currentInclusions.length &&
    nextInclusions.every((item, index) => item === currentInclusions[index])
  );
}

function assertExistingQuoteSaveAllowed(
  requestedMode: 'submit' | 'revise',
  quote: OpsSupplierQuote,
  input: Partial<SubmitSupplierQuoteInput>,
  request: OpsSupplierQuoteRequest,
): 'revise' | 'replay' {
  if (isSupplierQuoteLocked(quote.status)) {
    throw new BadRequestException('Supplier quote is already locked');
  }
  // A retried identical request is a replay: it makes no new version.
  if (isIdenticalQuoteResend(requestedMode, quote, input)) return 'replay';
  const window = supplierQuoteWindow({ status: request.status, dueDate: request.dueDate, revisionDueAt: request.revisionDueAt, quoteStatus: quote.status });
  if (window === 'closed') {
    throw new BadRequestException('The quote deadline has passed, so this quote can only change when PMCM asks for a revised quote.');
  }
  return 'revise';
}

function assertQuoteSaveAllowed(
  requestedMode: 'submit' | 'revise',
  quote: OpsSupplierQuote | null,
  input: Partial<SubmitSupplierQuoteInput>,
  request: OpsSupplierQuoteRequest,
): 'submit' | 'revise' | 'replay' {
  if (quote) return assertExistingQuoteSaveAllowed(requestedMode, quote, input, request);
  if (requestedMode === 'revise') throw new NotFoundException('Supplier quote not found');
  if (input.amount === undefined) throw new BadRequestException('Quote amount is required');
  return 'submit';
}

function quoteOutsideAcceptableRange(category: OpsSupplierCategory | null, amount: number) {
  const belowMin = typeof category?.acceptableMin === 'number' && amount < category.acceptableMin;
  const aboveMax = typeof category?.acceptableMax === 'number' && amount > category.acceptableMax;
  return Boolean(belowMin || aboveMax);
}

function requireVerifiedCommercialActor(
  actor: ResolvedEventOpsActor | undefined,
): ResolvedEventOpsActor & { id: string; verified: true } {
  const id = actor?.id?.trim();
  const name = actor?.name?.trim();
  const email = actor?.email?.trim();
  if (
    actor?.verified !== true ||
    !id ||
    !name ||
    (actor.role !== OpsUserRole.PmcmAdmin && actor.role !== OpsUserRole.System) ||
    (actor.role === OpsUserRole.PmcmAdmin && !email)
  ) {
    throw new ForbiddenException('A verified PMCM or system actor is required for this commercial action');
  }
  return { ...actor, id, name, email: email || undefined, verified: true };
}

/** What a supplier's quote save writes: the amount, whether it is outside the category's range, and the form. */
type QuoteSave = {
  amount: number;
  outsideAcceptableRange: boolean;
  revisedAt: Date;
  category: OpsSupplierCategory | null;
  input: Partial<SubmitSupplierQuoteInput>;
};

/** The quote deadline as the end of its day in Manila; it cannot already have passed. */
function futureQuoteDeadline(deadline: string | null | undefined): Date | null {
  if (!deadline) return null;
  const dueDate = quoteDeadlineInstant(parseDate(deadline));
  if (dueDate.getTime() < Date.now()) throw new BadRequestException('Quote deadline is in the past. Choose a deadline that has not passed yet.');
  return dueDate;
}

@Injectable()
export class CommercialWorkflowService implements CommercialWorkflowCommands {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_WRITER) private readonly auditWriter: AuditWriter,
    @Inject(NOTIFICATION_OUTBOX_WRITER) private readonly notificationOutboxWriter: NotificationOutboxWriter,
    private readonly workflowCommandService: WorkflowCommandService,
    @Inject(QUOTE_SUPPLIER_RESOLVER) private readonly quoteSupplierResolver: QuoteSupplierResolver,
    @Inject(PRISM_PORTAL_URLS) private readonly portals: PrismPortalUrls,
    @Inject(QUOTE_REQUEST_FILE_STORE) private readonly quoteFiles: QuoteRequestFileStore,
    @Inject(ACCOUNT_CONTACT_READ_MODEL) private readonly accounts: AccountContactReadModel,
    @Inject(ACCOUNT_PROVISIONING) private readonly accountProvisioning: AccountProvisioningPort,
  ) {}

  /**
   * A supplier quotes in the supplier portal, so one without an account yet is invited along with the request (a
   * pending invitation is sent again). Resolves true when an invitation went out with this request.
   */
  private async inviteSupplierWithoutAccount(supplier: OpsSupplier, actor: { id: string; name: string; role: string }) {
    const email = supplier.email.trim();
    if (!email || (await this.accounts.findApprovedRoleByEmail(email)) === OpsUserRole.Supplier) return false;
    const invitation = await this.accountProvisioning.provision({
      email, name: supplier.contactName.trim() || supplier.name, role: 'supplier', organization: supplier.name,
      source: 'supplier_directory', sourceId: supplier.id, actor,
    });
    return invitation.outcome === 'invited';
  }

  /** The supplier's email when on file; otherwise the name, which the outbox records as a failed row with its reason. */
  private async supplierRecipient(supplierId: string | null, supplierName: string) {
    const supplier = supplierId ? await this.prisma.opsSupplier.findUnique({ where: { id: supplierId }, select: { email: true } }) : null;
    return supplier?.email.trim() || supplierName;
  }

  async requestSupplierQuotes(eventId: string, input: RequestSupplierQuotesInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = requireVerifiedCommercialActor(actor);
    let event: { eventName: string; clientName: string } | null = null;
    let category: OpsSupplierCategory | null = null;
    let suppliersToRequest: OpsSupplier[] = [];
    let dueDate: Date | null = null;
    const fileObjectIds = [...new Set(input.fileObjectIds ?? [])];

    const requests = await this.workflowCommandService.execute<OpsSupplierQuoteRequest[], OpsSupplierQuoteRequest[]>({
      name: 'request_supplier_quotes',
      eventId,
      validateState: async () => {
        event = await this.prisma.opsEvent.findUnique({
          where: { id: eventId },
          select: { eventName: true, clientName: true },
        });
        if (!event) throw new NotFoundException('Event not found');

        category = await this.prisma.opsSupplierCategory.findUnique({ where: { id: input.categoryId } });
        if (!category) throw new NotFoundException('Supplier category not found');

        const selectedSuppliers = await this.suppliersToAsk(category.id, input.supplierIds);

        if (selectedSuppliers.length === 0) {
          throw new BadRequestException('Select at least one supplier for this quote request');
        }

        const selectedSupplierIds = new Set(selectedSuppliers.map((supplier) => supplier.id));
        const duplicateRequestSupplierIds = new Set(
          (
            await this.prisma.opsSupplierQuoteRequest.findMany({
              where: { eventId },
            })
          )
            .filter(
              (request) =>
                request.categoryId === category!.id &&
                request.supplierId &&
                selectedSupplierIds.has(request.supplierId) &&
                isOpsConstantValue(SupplierQuoteRequestStatus, request.status) &&
                request.status !== SupplierQuoteRequestStatus.Closed &&
                request.status !== SupplierQuoteRequestStatus.Expired,
            )
            .map((request) => request.supplierId as string),
        );
        suppliersToRequest = selectedSuppliers.filter((supplier) => !duplicateRequestSupplierIds.has(supplier.id));
        if (suppliersToRequest.length === 0) {
          throw new BadRequestException('Selected suppliers already have active quote requests for this event and category');
        }

        await this.assertFilesInEventLibrary(eventId, fileObjectIds);
        dueDate = futureQuoteDeadline(input.deadline);
      },
      write: () => {
        if (!event || !category) throw new NotFoundException('Supplier category not found');
        return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          const latestRound = await tx.opsSupplierQuoteRound.findFirst({
            where: { eventId, categoryId: category!.id },
            orderBy: { roundNumber: 'desc' },
          });
          const round = await tx.opsSupplierQuoteRound.create({
            data: {
              id: `round_${randomUUID()}`,
              eventId,
              categoryId: category!.id,
              roundNumber: (latestRound?.roundNumber ?? 0) + 1,
              fileObjectIds,
            },
          });
          // Transaction scope: DB reads/writes only. No external IO inside this callback.
          const requestData = suppliersToRequest.map((supplier) => {
            return {
              id: `qr_${randomUUID()}`,
              eventId,
              supplierId: supplier.id,
              categoryId: category!.id,
              supplierName: supplier.name,
              category: category!.name,
              dueDate,
              confidentialBid: Boolean(input.confidentialBid),
              // Only what PMCM wrote: the event, category and deadline already head the supplier's page.
              message: input.note ?? '',
              status: SupplierQuoteRequestStatus.Open,
              roundId: round.id,
            };
          });
          const created = await tx.opsSupplierQuoteRequest.createManyAndReturn({ data: requestData });
          const supplierOrder = new Map(suppliersToRequest.map((supplier, index) => [supplier.id, index]));
          return created.sort((left, right) =>
            (supplierOrder.get(left.supplierId ?? '') ?? Number.MAX_SAFE_INTEGER) -
            (supplierOrder.get(right.supplierId ?? '') ?? Number.MAX_SAFE_INTEGER),
          );
        });
      },
      sideEffects: async (requests) => {
        if (!category) return;
        const notifications = await Promise.all(requests.map(async (request) => {
          const supplier = suppliersToRequest.find((item) => item.id === request.supplierId);
          const invited = supplier ? await this.inviteSupplierWithoutAccount(supplier, verifiedActor) : false;
          const message = quoteRequestNotice({
            category: category!.name,
            link: supplierPortalRequestLink(this.portals.supplier, request.id),
            invited,
            fileCount: fileObjectIds.length,
          });
          return (['email', 'viber'] as const).map((channel) => writeNotification(this.notificationOutboxWriter,
            eventId,
            supplier?.email || request.supplierName,
            message,
            channel,
            { idempotencyKey: `supplier-quote-request:${request.id}:${channel}` },
          ));
        }));
        await Promise.all([
          ...notifications.flat(),
          writeAudit(this.auditWriter,
            eventId,
            verifiedActor.name,
            `Requested ${category.name} quotes from ${requests.length} supplier${requests.length === 1 ? '' : 's'}`,
            {
              actorRole: verifiedActor.role,
              actorEmail: verifiedActor.email,
              category: AuditCategory.Suppliers,
              actionType: 'create',
              affectedType: 'supplier_quote_request',
              metadata: {
                actorId: verifiedActor.id,
                confidentialBid: Boolean(input.confidentialBid),
                deadline: dueDate ? manilaCalendarDate(dueDate) : null,
                fileObjectIds,
              },
            },
          ),
        ]);
      },
    });
    return requests.map(mapSupplierQuoteRequest);
  }

  /** The event a PMCM-entered quote belongs to, and the quote request it answers when it names one, on that event. */
  private async requireQuoteTarget(eventId: string, requestId: string | undefined) {
    const event = await this.prisma.opsEvent.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    if (requestId && !(await this.prisma.opsSupplierQuoteRequest.findFirst({ where: { id: requestId, eventId }, select: { id: true } }))) {
      throw new NotFoundException('Quote request not found for this event');
    }
  }

  async addSupplierQuote(eventId: string, input: AddSupplierQuoteInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = requireVerifiedCommercialActor(actor);
    let supplierName: string | undefined;
    let category: string | undefined;
    let categoryId: string | null = null;
    let amount = 0;
    let outsideAcceptableRange = false;
    let categoryRange: OpsSupplierCategory | null = null;
    let directorySupplier: Awaited<ReturnType<QuoteSupplierResolver['resolveQuoteSupplier']>> = null;

    const quote = await this.workflowCommandService.execute<OpsSupplierQuote>({
      name: 'add_supplier_quote',
      eventId,
      validateState: async () => {
        await this.requireQuoteTarget(eventId, input.requestId);

        directorySupplier = await this.quoteSupplierResolver.resolveQuoteSupplier(input);

        supplierName = directorySupplier?.name ?? input.supplierName;
        category = directorySupplier?.category.name ?? input.category;
        categoryId = directorySupplier?.categoryId ?? input.categoryId ?? null;
        if (!supplierName || !category) {
          throw new BadRequestException('Supplier name and category are required');
        }

        categoryRange = categoryId
          ? await this.prisma.opsSupplierCategory.findUnique({ where: { id: categoryId } })
          : null;
        amount = input.amount ?? 0;
        outsideAcceptableRange =
          amount > 0 &&
          Boolean(
            (typeof categoryRange?.acceptableMin === 'number' && amount < categoryRange.acceptableMin) ||
              (typeof categoryRange?.acceptableMax === 'number' && amount > categoryRange.acceptableMax),
          );
      },
      write: () => {
        if (!supplierName || !category) throw new BadRequestException('Supplier name and category are required');
        return this.prisma.opsSupplierQuote.create({
          data: {
            id: `quote_${randomUUID()}`,
            eventId,
            requestId: input.requestId ?? null,
            supplierId: directorySupplier?.id ?? null,
            categoryId,
            supplierName,
            category,
            amount,
            inclusions: toPrismaJson(input.inclusions ?? []),
            paymentTerms: input.paymentTerms ?? '',
            notes: input.notes ?? '',
            acceptableMin: categoryRange?.acceptableMin ?? null,
            acceptableMax: categoryRange?.acceptableMax ?? null,
            outsideAcceptableRange,
            status: input.status ?? SupplierQuoteStatus.Received,
          },
        });
      },
      // PMCM logged this quote itself, so nobody is notified: a supplier asked for a quote gets the request link from
      // the quote request flow, and PMCM needs no notice of its own entry.
      sideEffects: async (quote) => {
        await writeAudit(this.auditWriter,
          eventId,
          verifiedActor.name,
          `${input.status === 'requested' ? 'Requested' : 'Submitted'} supplier quote: ${quote.supplierName}`,
          {
            actorRole: verifiedActor.role,
            actorEmail: verifiedActor.email,
            category: AuditCategory.Suppliers,
            affectedType: 'supplier_quote',
            affectedId: quote.id,
            affectedLabel: quote.supplierName,
            metadata: { actorId: verifiedActor.id },
          },
        );
      },
    });
    return mapSupplierQuote(quote);
  }

  /** UAT PRO-4: the ids of the files PMCM attached to this request's round, in the order PMCM chose them. */
  private async roundFileIds(request: OpsSupplierQuoteRequest): Promise<string[]> {
    if (!request.roundId) return [];
    const round = await this.prisma.opsSupplierQuoteRound.findUnique({ where: { id: request.roundId }, select: { fileObjectIds: true } });
    return round?.fileObjectIds ?? [];
  }

  /** UAT PRO-4: the files PMCM attached to a supplier's own request that are still in the event's files. */
  async quoteRequestFiles(request: OpsSupplierQuoteRequest): Promise<QuoteRequestFile[]> {
    const fileIds = await this.roundFileIds(request);
    const described = await this.quoteFiles.describeEventLibraryFiles(request.eventId, fileIds);
    return fileIds.flatMap((id) => described.get(id) ?? []);
  }

  /** UAT PRO-4: one attached file of a supplier's own request. A file PMCM later removed from the event is gone. */
  async readQuoteRequestFile(request: OpsSupplierQuoteRequest, fileId: string) {
    if (!(await this.roundFileIds(request)).includes(fileId)) throw new NotFoundException('File not found');
    const download = await this.quoteFiles.readEventLibraryFile(request.eventId, fileId);
    if (!download) throw new NotFoundException('PMCM removed this file from the event.');
    return download;
  }

  /** A supplier's quote on their own request; the caller has already checked the request is theirs. */
  async submitSupplierQuote(requestId: string, input: SubmitSupplierQuoteInput) {
    return mapSupplierQuoteForSupplier(await this.saveSupplierQuote(requestId, input, 'submit'));
  }

  async reviseSupplierQuote(requestId: string, input: Partial<SubmitSupplierQuoteInput>) {
    return mapSupplierQuoteForSupplier(await this.saveSupplierQuote(requestId, input, 'revise'));
  }

  async selectSupplierQuote(eventId: string, quoteId: string, actor: ResolvedEventOpsActor) {
    const verifiedActor = requireVerifiedCommercialActor(actor);
    let quote: OpsSupplierQuote | null = null;
    let competingQuotes: Array<Pick<OpsSupplierQuote, 'id' | 'supplierId' | 'supplierName'>> = [];

    const selected = await this.workflowCommandService.execute<SelectSupplierQuoteResult, OpsSupplierQuote>({
      name: 'select_supplier_quote',
      eventId,
      validateState: async () => {
        const [event, foundQuote] = await Promise.all([
          this.prisma.opsEvent.findUnique({ where: { id: eventId } }),
          this.prisma.opsSupplierQuote.findUnique({ where: { id: quoteId } }),
        ]);
        if (!event) throw new NotFoundException('Event not found');
        if (!foundQuote || foundQuote.eventId !== eventId) throw new NotFoundException('Supplier quote not found');
        if (foundQuote.status === SupplierQuoteStatus.NotSelected) {
          throw new BadRequestException(
            'This bid was released when another supplier was selected, so it cannot be selected again. Reselecting a released bid is not supported.',
          );
        }
        quote = foundQuote;
        competingQuotes = await this.prisma.opsSupplierQuote.findMany({
          where: { eventId, category: foundQuote.category, id: { not: foundQuote.id } },
          select: { id: true, supplierId: true, supplierName: true },
        });
      },
      write: async () => {
        if (!quote) throw new NotFoundException('Supplier quote not found');
        if (isSupplierQuoteLocked(quote.status)) {
          return { quote, selectedNow: false, notSelected: [] };
        }

        const selected = await this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          await this.assertSupplierCapacityAvailable(tx, eventId, quote!);
          // Transaction scope: DB reads/writes only. No external IO inside this callback.
          await tx.opsSupplierQuote.updateMany({
            where: { eventId, category: quote!.category, id: { not: quote!.id } },
            data: { status: SupplierQuoteStatus.NotSelected },
          });

          const nextSelected = await tx.opsSupplierQuote.update({
            where: { id: quote!.id },
            data: { status: SupplierQuoteStatus.Selected, selectedAt: new Date(), lockedAt: new Date() },
          });

          if (quote!.requestId) {
            await tx.opsSupplierQuoteRequest.update({
              where: { id: quote!.requestId },
              data: { status: SupplierQuoteRequestStatus.Selected },
            });
          }

          // Only this category's other open requests close; a quote without a category id is matched by its category name.
          await tx.opsSupplierQuoteRequest.updateMany({
            where: {
              eventId,
              ...(quote!.categoryId ? { categoryId: quote!.categoryId } : { category: quote!.category }),
              ...(quote!.requestId ? { id: { not: quote!.requestId } } : {}),
              status: { notIn: [SupplierQuoteRequestStatus.Selected, SupplierQuoteRequestStatus.Closed, SupplierQuoteRequestStatus.Expired] },
            },
            data: { status: SupplierQuoteRequestStatus.Closed },
          });

          return nextSelected;
        });

        return { quote: selected, selectedNow: true, notSelected: competingQuotes };
      },
      sideEffects: async (result) => {
        if (!result.selectedNow) return;
        const [event, schedule] = await Promise.all([
          this.prisma.opsEvent.findUnique({ where: { id: eventId }, select: { eventName: true, eventDate: true } }),
          result.quote.requestId
            ? this.prisma.opsSupplierSchedule.findUnique({ where: { requestId: result.quote.requestId } })
            : Promise.resolve(null),
        ]);
        const selectionNotice = event
          ? buildSupplierAssignmentNotice({
              eventName: event.eventName,
              eventDate: event.eventDate,
              category: result.quote.category,
              amount: result.quote.amount,
              inclusions: result.quote.inclusions,
              paymentTerms: result.quote.paymentTerms,
              ingress: schedule,
            })
          : 'Your supplier quote was selected';
        await Promise.all([
          writeAudit(this.auditWriter, eventId, verifiedActor.name, `Selected supplier quote: ${result.quote.supplierName}`, {
            actorRole: verifiedActor.role,
            actorEmail: verifiedActor.email,
            category: AuditCategory.Suppliers,
            affectedType: 'supplier_quote',
            affectedId: result.quote.id,
            affectedLabel: result.quote.supplierName,
            metadata: { actorId: verifiedActor.id },
          }),
          writeNotification(
            this.notificationOutboxWriter,
            eventId,
            await this.supplierRecipient(result.quote.supplierId, result.quote.supplierName),
            selectionNotice,
            'email',
            { idempotencyKey: `supplier-quote-result:${result.quote.id}:selected` },
          ),
          ...await Promise.all(result.notSelected.map(async (rejected) =>
            // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: bounded by the other quotes for this event and category (competingQuotes above, read without a take); one outbox write per rejected quote with its own idempotency key, so the writes are not batched.
            writeNotification(
              this.notificationOutboxWriter,
              eventId,
              await this.supplierRecipient(rejected.supplierId, rejected.supplierName),
              'PMCM selected another supplier for this event. Thank you for submitting a quote.',
              'email',
              { idempotencyKey: `supplier-quote-result:${result.quote.id}:${rejected.id}:not-selected` },
            ),
          )),
        ]);
      },
      project: (result) => result.quote,
    });
    return mapSupplierQuote(selected);
  }

  async setSupplierAvailability(supplierId: string, input: SupplierAvailabilityInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = requireVerifiedCommercialActor(actor);
    const availableOn = new Date(`${input.availableOn}T00:00:00.000Z`);
    return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const result = await tx.opsSupplierAvailability.upsert({
        where: { supplierId_availableOn: { supplierId, availableOn } },
        create: { id: `avail_${randomUUID()}`, supplierId, availableOn, capacity: input.capacity, blocked: Boolean(input.blocked), notes: input.notes ?? '' },
        update: { capacity: input.capacity, blocked: Boolean(input.blocked), notes: input.notes ?? '' },
      });
      await writeAudit(this.auditWriter, undefined, verifiedActor.name, `Updated supplier availability: ${supplierId}`, {
        actorRole: verifiedActor.role,
        actorEmail: verifiedActor.email,
        actionType: AuditActionType.Update,
        category: AuditCategory.Suppliers,
        affectedType: 'supplier_availability',
        affectedId: result.id,
        metadata: { actorId: verifiedActor.id, supplierId, availableOn: input.availableOn, capacity: input.capacity, blocked: Boolean(input.blocked) },
      }, { prisma: tx, actorId: verifiedActor.id, correlationId: `supplier-availability:${result.id}` });
      return result;
    });
  }

  async getQuoteRoundComparison(eventId: string, roundId: string, actorRole: string) {
    if (actorRole === 'supplier') throw new BadRequestException('Supplier comparison access is forbidden');
    const round = await this.prisma.opsSupplierQuoteRound.findFirst({ where: { id: roundId, eventId }, include: { requests: { include: { quotes: true } }, category: true } });
    if (!round) throw new NotFoundException('Quote round not found');
    return { id: round.id, eventId: round.eventId, category: round.category.name, roundNumber: round.roundNumber, status: round.status,
      bids: round.requests.flatMap((request) => request.quotes.map((quote) => ({ id: quote.id, requestId: request.id, supplierId: quote.supplierId, supplierName: quote.supplierName, amount: quote.amount, inclusions: quote.inclusions, paymentTerms: quote.paymentTerms, notes: quote.notes, outsideAcceptableRange: quote.outsideAcceptableRange, status: quote.status, revisionNumber: quote.revisionNumber, previousAmount: quote.previousAmount }))) };
  }

  private async assertSupplierCapacityAvailable(tx: Prisma.TransactionClient, eventId: string, quote: OpsSupplierQuote) {
    if (!quote.supplierId) return;
    const eventDate = await tx.opsEvent.findUnique({ where: { id: eventId }, select: { eventDate: true } });
    if (!eventDate) return;
    const availability = await tx.opsSupplierAvailability.findUnique({
      where: { supplierId_availableOn: { supplierId: quote.supplierId, availableOn: eventDate.eventDate } },
    });
    if (availability && (availability.blocked || availability.capacity < 1)) throw new BadRequestException('Supplier gap warning: supplier is unavailable for the event date');
    if (!availability) return;
    const assignedCount = await tx.opsSupplierQuoteRequest.count({ where: { eventId, supplierId: quote.supplierId, status: SupplierQuoteRequestStatus.Selected, assignmentStatus: { in: ['pending_confirmation', 'confirmed'] } } });
    if (assignedCount >= availability.capacity) throw new BadRequestException('Supplier gap warning: supplier capacity is already committed for the event date');
  }

  /**
   * A compare-and-swap on the version the supplier was updating: validateState read it outside this transaction, so
   * of two concurrent updates only one matches; the other is refused instead of silently overwriting it. An answered
   * ask is closed: the supplier is back to waiting for PMCM.
   */
  private async reviseQuoteVersion(tx: Prisma.TransactionClient, quote: OpsSupplierQuote, request: OpsSupplierQuoteRequest, save: QuoteSave) {
    const { input, category } = save;
    const { count } = await tx.opsSupplierQuote.updateMany({
      where: { id: quote.id, revisionNumber: quote.revisionNumber, status: { notIn: [SupplierQuoteStatus.Selected, SupplierQuoteStatus.Locked, SupplierQuoteStatus.NotSelected] } },
      data: {
        previousAmount: quote.amount,
        amount: save.amount,
        ...(input.inclusions ? { inclusions: toPrismaJson(input.inclusions) } : {}),
        ...(input.paymentTerms !== undefined ? { paymentTerms: input.paymentTerms } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        acceptableMin: category?.acceptableMin ?? quote.acceptableMin ?? null,
        acceptableMax: category?.acceptableMax ?? quote.acceptableMax ?? null,
        outsideAcceptableRange: save.outsideAcceptableRange,
        status: SupplierQuoteStatus.Revised,
        revisionNumber: { increment: 1 },
        revisedAt: save.revisedAt,
      },
    });
    if (count === 0) {
      throw new ConflictException('Your quote changed while this update was being sent. Refresh to see the latest version.');
    }
    const saved = await tx.opsSupplierQuote.findUniqueOrThrow({ where: { id: quote.id } });
    await this.recordQuoteVersion(tx, saved, request.status === SupplierQuoteRequestStatus.RevisionRequested ? request.revisionNote : null);
    await tx.opsSupplierQuoteRequest.update({
      where: { id: request.id },
      data: { status: SupplierQuoteRequestStatus.Revised, revisionNote: null, revisionDueAt: null },
    });
    return saved;
  }

  /**
   * Two first submissions can both pass validateState before either quote exists. Claiming the request here lets only
   * one create the quote: the other replays it when it sent the same quote, and is refused otherwise.
   */
  private async createFirstQuote(tx: Prisma.TransactionClient, request: OpsSupplierQuoteRequest, save: QuoteSave): Promise<{ quote: OpsSupplierQuote; replay: boolean }> {
    const { input, category } = save;
    const claimed = await tx.opsSupplierQuoteRequest.updateMany({
      where: { id: request.id, status: request.status },
      data: { status: SupplierQuoteRequestStatus.Submitted },
    });
    if (claimed.count === 0) {
      const winner = await tx.opsSupplierQuote.findFirst({ where: { requestId: request.id } });
      if (winner && isIdenticalQuoteResend('submit', winner, input)) return { quote: winner, replay: true };
      throw new ConflictException('A quote was already sent for this request. Refresh to see it, then revise it if needed.');
    }
    const saved = await tx.opsSupplierQuote.create({
      data: {
        id: `quote_${randomUUID()}`,
        eventId: request.eventId,
        requestId: request.id,
        supplierId: request.supplierId ?? null,
        categoryId: request.categoryId ?? null,
        supplierName: request.supplierName,
        category: request.category,
        amount: save.amount,
        inclusions: toPrismaJson(input.inclusions ?? []),
        paymentTerms: input.paymentTerms ?? '',
        notes: input.notes ?? '',
        acceptableMin: category?.acceptableMin ?? null,
        acceptableMax: category?.acceptableMax ?? null,
        outsideAcceptableRange: save.outsideAcceptableRange,
        status: SupplierQuoteStatus.Received,
        revisionNumber: 1,
      },
    });
    await this.recordQuoteVersion(tx, saved, null);
    return { quote: saved, replay: false };
  }

  /** The suppliers PMCM picked in the category, or every Tier 1 supplier in it when PMCM picked none. */
  private suppliersToAsk(categoryId: string, supplierIds: string[] | undefined) {
    if (supplierIds?.length) return this.prisma.opsSupplier.findMany({ where: { id: { in: supplierIds }, categoryId }, orderBy: { name: 'asc' } });
    return this.prisma.opsSupplier.findMany({ where: { categoryId, tier: 'tier_1' }, orderBy: { name: 'asc' } });
  }

  /** Files attached to a quote request come from the event's own library. */
  private async assertFilesInEventLibrary(eventId: string, fileObjectIds: string[]) {
    if (!fileObjectIds.length) return;
    if ((await this.quoteFiles.describeEventLibraryFiles(eventId, fileObjectIds)).size !== fileObjectIds.length) {
      throw new BadRequestException("An attached file is no longer in this event's files. Choose the files again.");
    }
  }

  private async saveSupplierQuote(
    requestId: string,
    input: Partial<SubmitSupplierQuoteInput>,
    requestedMode: 'submit' | 'revise',
  ) {
    let request: OpsSupplierQuoteRequest | null = null;
    let quote: OpsSupplierQuote | null = null;
    let category: OpsSupplierCategory | null = null;
    let amount = 0;
    let outsideAcceptableRange = false;
    let effectiveMode: 'submit' | 'revise' | 'replay' = requestedMode;
    const revisedAt = new Date();

    return this.workflowCommandService.execute<OpsSupplierQuote>({
      name: requestedMode === 'submit' ? 'submit_supplier_quote' : 'revise_supplier_quote',
      validateState: async () => {
        const foundRequest = await this.prisma.opsSupplierQuoteRequest.findUnique({ where: { id: requestId } });
        if (!foundRequest) throw new NotFoundException('Quote request not found');

        request = await this.expireQuoteRequestIfNeeded(foundRequest);
        if (isSupplierQuoteRequestClosed(request.status)) {
          throw new BadRequestException('Quote request is already closed');
        }

        quote = await this.prisma.opsSupplierQuote.findFirst({ where: { requestId: request.id } });
        effectiveMode = assertQuoteSaveAllowed(requestedMode, quote, input, request);
        category = request.categoryId
          ? await this.prisma.opsSupplierCategory.findUnique({ where: { id: request.categoryId } })
          : null;
        amount = input.amount ?? quote?.amount ?? 0;
        outsideAcceptableRange = quoteOutsideAcceptableRange(category, amount);
      },
      write: () => {
        if (!request) throw new NotFoundException('Quote request not found');
        const activeRequest = request;
        if (effectiveMode === 'replay') {
          if (!quote) throw new NotFoundException('Supplier quote not found');
          return Promise.resolve(quote);
        }
        return this.prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          // Transaction scope: DB reads/writes only. No external IO inside this callback.
          const save: QuoteSave = { amount, outsideAcceptableRange, revisedAt, category, input };
          if (effectiveMode === 'revise') {
            if (!quote) throw new NotFoundException('Supplier quote not found');
            return this.reviseQuoteVersion(tx, quote, activeRequest, save);
          }
          const first = await this.createFirstQuote(tx, activeRequest, save);
          if (first.replay) effectiveMode = 'replay';
          return first.quote;
        });
      },
      sideEffects: async (saved) => {
        if (!request || effectiveMode === 'replay') return;
        await Promise.all([
          writeAudit(this.auditWriter,
            request.eventId,
            'Supplier',
            `${effectiveMode === 'revise' ? 'Revised' : 'Submitted'} quote from ${request.supplierName}`,
            {
              category: AuditCategory.Suppliers,
              actionType: effectiveMode === 'revise' ? 'update' : 'create',
              affectedType: 'supplier_quote',
              affectedId: saved.id,
              affectedLabel: request.supplierName,
            },
          ),
          writeNotification(this.notificationOutboxWriter,
            request.eventId,
            'PMCM Admin',
            `${request.supplierName} ${effectiveMode === 'revise' ? 'revised' : 'submitted'} a ${request.category} quote`,
            'in_app',
          ),
        ]);
      },
    });
  }

  /** Saves where a request stands now: an expired request, or a lapsed ask for a revised quote. */
  private async expireQuoteRequestIfNeeded(request: OpsSupplierQuoteRequest) {
    const current = resolveQuoteRequestStatus(request);
    if (current.status === request.status) return request;
    return this.prisma.opsSupplierQuoteRequest.update({
      where: { id: request.id },
      data: { status: current.status, revisionNote: current.revisionNote, revisionDueAt: current.revisionDueAt },
    });
  }

  /** Keeps a version of the quote as it now stands; `askedNote` is PMCM's ask that this version answered. */
  private recordQuoteVersion(tx: Prisma.TransactionClient, quote: OpsSupplierQuote, askedNote: string | null) {
    // The id is stable, like the migration's backfill, so a replayed save never stores the same version twice.
    return tx.opsSupplierQuoteVersion.createMany({
      data: [{
        id: `qv_${quote.id}_${quote.revisionNumber}`,
        quoteId: quote.id,
        versionNumber: quote.revisionNumber,
        amount: quote.amount,
        inclusions: toPrismaJson(normalizedInclusions(quote.inclusions)),
        paymentTerms: quote.paymentTerms,
        notes: quote.notes,
        outsideAcceptableRange: quote.outsideAcceptableRange,
        askedNote,
      }],
      skipDuplicates: true,
    });
  }

  private async versionsOf(quoteId: string, audience: 'pmcm' | 'supplier'): Promise<PrismSupplierQuoteVersion[]> {
    const rows = await this.prisma.opsSupplierQuoteVersion.findMany({ where: { quoteId }, orderBy: { versionNumber: 'asc' } });
    return rows.map(audience === 'pmcm' ? mapQuoteVersion : mapQuoteVersionForSupplier);
  }

  /** PMCM: every version of a quote on the event, oldest first. */
  async quoteVersions(eventId: string, quoteId: string, actor: ResolvedEventOpsActor) {
    requireVerifiedCommercialActor(actor);
    const quote = await this.prisma.opsSupplierQuote.findFirst({ where: { id: quoteId, eventId }, select: { id: true } });
    if (!quote) throw new NotFoundException('Supplier quote not found');
    return { versions: await this.versionsOf(quote.id, 'pmcm') };
  }

  /** A supplier's own quote on their request, every version, oldest first; none before they quote. */
  async supplierQuoteVersions(request: OpsSupplierQuoteRequest) {
    const quote = await this.prisma.opsSupplierQuote.findFirst({ where: { requestId: request.id }, select: { id: true } });
    return { versions: quote ? await this.versionsOf(quote.id, 'supplier') : [] };
  }

  /**
   * PMCM asks the supplier for a revised quote: what should change and the day it is due. One ask is open at a time
   * per request, and PMCM can ask again once it is answered or lapsed. The supplier is told by email.
   */
  async askForQuoteRevision(eventId: string, quoteId: string, input: AskQuoteRevisionInput, actor: ResolvedEventOpsActor) {
    const verifiedActor = requireVerifiedCommercialActor(actor);
    const quote = await this.prisma.opsSupplierQuote.findFirst({ where: { id: quoteId, eventId } });
    if (!quote?.requestId) throw new NotFoundException('Supplier quote not found');
    if (isSupplierQuoteLocked(quote.status) || quote.status === SupplierQuoteStatus.NotSelected) {
      throw new BadRequestException('This quote is closed, so PMCM can no longer ask for a revision.');
    }
    const found = await this.prisma.opsSupplierQuoteRequest.findUnique({ where: { id: quote.requestId } });
    if (!found) throw new NotFoundException('Quote request not found');
    const request = await this.expireQuoteRequestIfNeeded(found);
    if (request.status === SupplierQuoteRequestStatus.RevisionRequested) {
      throw new ConflictException('PMCM already asked this supplier for a revised quote. Wait for their answer or its due date.');
    }
    if (isSupplierQuoteRequestClosed(request.status)) throw new BadRequestException('Quote request is already closed');
    const revisionDueAt = manilaDayEnd(input.dueDate);
    if (revisionDueAt.getTime() <= Date.now()) throw new BadRequestException('Choose a due date that has not passed yet.');
    const note = input.note.trim();
    const { count } = await this.prisma.opsSupplierQuoteRequest.updateMany({
      where: { id: request.id, status: request.status },
      data: { status: SupplierQuoteRequestStatus.RevisionRequested, revisionNote: note, revisionDueAt },
    });
    if (count === 0) throw new ConflictException('This request changed while PMCM was asking. Refresh and try again.');
    const supplier = request.supplierId ? await this.prisma.opsSupplier.findUnique({ where: { id: request.supplierId }, select: { email: true } }) : null;
    const message = `PMCM asked you to revise your ${request.category} quote. ${note} Send your revised quote by ${manilaCalendarDate(revisionDueAt)}: ${supplierPortalRequestLink(this.portals.supplier, request.id)}`;
    await Promise.all([
      ...(['email', 'viber'] as const).map((channel) => writeNotification(this.notificationOutboxWriter,
        eventId,
        supplier?.email.trim() || request.supplierName,
        message,
        channel,
        { idempotencyKey: `supplier-quote-revision:${request.id}:${revisionDueAt.toISOString()}:${channel}` },
      )),
      writeAudit(this.auditWriter, eventId, verifiedActor.name, `Asked ${request.supplierName} for a revised ${request.category} quote`, {
        actorRole: verifiedActor.role,
        actorEmail: verifiedActor.email,
        category: AuditCategory.Suppliers,
        actionType: 'update',
        affectedType: 'supplier_quote_request',
        affectedId: request.id,
        affectedLabel: request.supplierName,
        metadata: { actorId: verifiedActor.id, quoteId: quote.id, note, dueDate: input.dueDate },
      }),
    ]);
    return { requestId: request.id, revisionDueAt: revisionDueAt.toISOString() };
  }
}
