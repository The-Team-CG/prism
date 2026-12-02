import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import type { OpsStoredObject, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { PrismaService } from '@prism/kernel/database';
import {
  AUDIT_WRITER,
  EventAccessPolicyService,
  canAccessStoredObject,
  canDownloadStoredObject,
  canListStoredObject,
  requirementVisibilityFor,
  resolveFileEventScope,
  writeAudit,
  type AuditWriter,
  type FileAccessContext,
  type ResolvedEventOpsActor,
} from '@prism/kernel/access-control';
import { AuditActionType, AuditCategory, OpsUserRole, type OpsUserRole as OpsUserRoleValue } from '@prism/kernel/event-core';
import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import type { PrismEventGameLobbyLogoUploadTicket, PrismEventGameMediaAuthorization, PrismEventGameMediaUploadTicket, PrismStorageDownloadAuthorization, PrismStoredObject, StorageUsage } from '@prism/types';
import { PLATFORM_REFERENCE_READ_MODEL, type PlatformReferenceReadModel, type PlatformStorageEventScope } from '@prism/contexts/read-models';
import {
  STORAGE_ADAPTER,
  type GuestFeedbackMediaReference,
  type GuestFeedbackMediaStore,
  type StorageAdapter,
  type StorageLifecycleState,
  type StorageAdapterRequest,
  type StorageRequestResult,
  type StorageServiceConfirmation,
  type StorageServiceByteDownload,
  type StorageServiceByteUpload,
  type StorageServiceDeletion,
  type StorageServiceDownload,
  type StorageServiceRequest,
  type StorageUploadLocation,
  type StoredSupplierUploadLookup,
  type StoredSupplierUploadReader,
  type StoredSupplierUploadReference,
  STORED_REQUIREMENT_UPLOAD_READER,
  type StoredRequirementUploadReader,
  type StoredRequirementUploadReference,
  type StoredReceiptEvidence,
  type StoredReceiptEvidenceReader,
  COMMUNICATION_ATTACHMENT_GATE,
  type CommunicationAttachmentGate,
  type StoredCommunicationAttachment,
  type StoredCommunicationAttachmentReader,
  type StoredCommunicationAttachmentRecord,
  type QuoteRequestFile,
  type QuoteRequestFileStore,
} from '../../contracts/storage/storage.port';
import { StorageValidationService } from './storage-validation.service';

// Retention and legal-hold policy is owned by W29 and is not implemented here.

// Keep the generic storage API closed to owner pairs without production callers.
// This allowlist does not validate target-row existence; each owner capability must do that.
const STORAGE_OWNER_USAGE_REGISTRY: Readonly<Record<string, readonly StorageUsage[]>> = {
  billing_statement: ['event_deliverable'],
  client_review_item: ['event_deliverable'],
  // event_deliverable: a file PMCM shares from the event's Files library. Only PMCM may upload it.
  // quote_request_attachment: a file PMCM uploads only for the suppliers on a quote request (UAT PRO-4).
  event: ['client_document', 'signed_conforme', 'guest_feedback_media', 'event_deliverable', 'quote_request_attachment'],
  event_game_definition: ['event_game_media'],
  event_game_lobby: ['event_game_branding'],
  payment_receipt: ['payment_receipt_evidence'],
  proposal_version: ['event_deliverable'],
  supplier: ['supplier_document'],
  communication_thread: ['communication_attachment'],
};

const RECEIPT_EVIDENCE_LOOKUP_LIMIT = 500;

function receiptEvidenceOf(object: OpsStoredObject): StoredReceiptEvidence {
  return { objectId: object.id, fileName: object.originalFileName, contentType: object.contentType, byteSize: object.declaredByteSize };
}

function isConfirmedSupplierUpload(object: OpsStoredObject | null, input: StoredSupplierUploadLookup): object is OpsStoredObject {
  if (!object) return false;
  const targetSuffix = object.logicalTarget.slice(input.logicalTargetPrefix.length);
  const validTarget = object.logicalTarget.startsWith(input.logicalTargetPrefix) &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetSuffix);
  const validChecksum = !input.checksumSha256 || object.checksumSha256.toLowerCase() === input.checksumSha256.toLowerCase();
  return object.eventId === input.eventId && object.usage === 'supplier_document' &&
    object.ownerRecordType === 'supplier' && object.ownerRecordId === input.supplierId &&
    object.lifecycleState === 'stored' && validTarget && validChecksum;
}

/**
 * UAT PRO-4: files PMCM can send with a quote request: the event's library (PMCM's shared files and the client's
 * documents) and files uploaded only for suppliers. Stored and not deleted.
 */
function eventLibraryFile(eventId: string) {
  return { eventId, ownerRecordType: 'event', ownerRecordId: eventId, usage: { in: ['event_deliverable', 'client_document', 'quote_request_attachment'] }, lifecycleState: 'stored', deletedAt: null };
}

function quoteRequestFileOf(object: OpsStoredObject): QuoteRequestFile {
  return { id: object.id, fileName: object.originalFileName, contentType: object.contentType, byteSize: object.declaredByteSize };
}

function isSupportedStorageOwner(ownerRecordType: string, usage: string) {
  return STORAGE_OWNER_USAGE_REGISTRY[ownerRecordType]?.includes(usage as StorageUsage) ?? false;
}

/**
 * Write-path access: uploaders reach their own requested objects. Requirement
 * narrowing and billing sent state apply to reads only.
 */
const WRITE_ACCESS_CONTEXT: FileAccessContext = { requirementVisibility: [], billingStatementSent: false };

function sameUploadOwnerAndActor(object: OpsStoredObject, input: StorageServiceRequest) {
  return object.eventId === input.eventId && object.ownerRecordType === input.ownerRecordType &&
    object.ownerRecordId === input.ownerRecordId && object.uploaderActorId === (input.actor.id ?? 'unknown') &&
    object.uploaderActorRole === input.actor.role && object.usage === input.usage && object.logicalTarget === input.logicalTarget;
}

function sameUploadContent(object: OpsStoredObject, input: StorageServiceRequest, declaration: ReturnType<StorageValidationService['validateDeclaration']>) {
  return object.contentType === declaration.contentType && object.declaredByteSize === declaration.byteSize &&
    object.checksumSha256 === declaration.checksumSha256 && object.eventId === input.eventId;
}

/** An account-wide client file search returns at most this many matches. */
const CLIENT_FILE_SEARCH_LIMIT = 100;

/** An upload left requested or failed this long is abandoned. */
const ABANDONED_UPLOAD_DAYS = 3;
const ABANDONED_UPLOAD_BATCH = 200;
/** How many pages of conversation files one sweep reads past sent ones before it stops until the next run. */
const UNATTACHED_SWEEP_MAX_PAGES = 50;
/** An event's file list shows at most this many files the actor may see, read in pages of EVENT_FILE_PAGE. */
const EVENT_FILE_LIST_LIMIT = 500;
const EVENT_FILE_PAGE = 500;
const EVENT_FILE_MAX_PAGES = 20;
/** A conversation file stored but never attached to a message this long is removed. */
const UNATTACHED_CONVERSATION_FILE_HOURS = 24;
const ABANDONED_UPLOAD_CLEANUP_ACTOR: ResolvedEventOpsActor = {
  id: 'system:abandoned-upload-cleanup',
  role: OpsUserRole.System,
  name: 'Abandoned upload cleanup',
  email: 'system@prism.local',
  explicit: true,
  verified: true,
};

/** Supplier evidence and issued statements stay on record; only a stored object can be deleted. */
function assertDeletable(object: { ownerRecordType: string; usage: string; lifecycleState: string }) {
  if (object.ownerRecordType === 'supplier' && object.usage === 'supplier_document') {
    throw new ConflictException('Supplier workflow evidence is immutable; submit a new version instead');
  }
  if (object.ownerRecordType === 'billing_statement') {
    throw new ConflictException("This is an issued billing statement's PDF and part of the billing record. Issue a corrected statement instead.");
  }
  if (object.lifecycleState !== 'stored') throw new ConflictException('Only a stored object can be deleted');
}

@Injectable()
export class StorageObjectService implements StoredSupplierUploadReader, StoredRequirementUploadReader, StoredReceiptEvidenceReader, StoredCommunicationAttachmentReader, GuestFeedbackMediaStore, QuoteRequestFileStore {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accessPolicy: EventAccessPolicyService,
    private readonly validation: StorageValidationService,
    @Optional() @Inject(STORAGE_ADAPTER) private readonly adapter?: StorageAdapter,
    @Optional() @Inject(PLATFORM_REFERENCE_READ_MODEL) private readonly platformReferences?: PlatformReferenceReadModel,
    @Optional() @Inject(AUDIT_WRITER) private readonly auditWriter?: AuditWriter,
    @Optional() @Inject(COMMUNICATION_ATTACHMENT_GATE) private readonly attachmentGate?: CommunicationAttachmentGate,
  ) {}

  async findConfirmedSupplierUpload(input: StoredSupplierUploadLookup): Promise<StoredSupplierUploadReference | null> {
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!isConfirmedSupplierUpload(object, input)) return null;
    return {
      id: object.id,
      originalFileName: object.originalFileName,
      contentType: object.contentType,
      declaredByteSize: object.declaredByteSize,
      checksumSha256: object.checksumSha256,
    };
  }

  async findStoredRequirementUpload(input: { eventId: string; objectId: string; context?: PrismTransactionContext }): Promise<StoredRequirementUploadReference | null> {
    const object = await this.database(input.context).opsStoredObject.findFirst({ where: { id: input.objectId, eventId: input.eventId, lifecycleState: 'stored', deletedAt: null } });
    if (!object) return null;
    return {
      id: object.id, eventId: object.eventId, logicalTarget: object.logicalTarget, ownerRecordType: object.ownerRecordType, ownerRecordId: object.ownerRecordId,
      usage: object.usage as StorageUsage, lifecycleState: object.lifecycleState as StorageLifecycleState,
      originalFileName: object.originalFileName, contentType: object.contentType, declaredByteSize: object.declaredByteSize,
      uploaderActorId: object.uploaderActorId, uploaderActorRole: object.uploaderActorRole,
    };
  }

  async findStoredFileExpiries(input: { eventId: string; objectIds: string[] }): Promise<Map<string, Date>> {
    if (input.objectIds.length === 0) return new Map();
    const objects = await this.prisma.opsStoredObject.findMany({
      where: { id: { in: input.objectIds }, eventId: input.eventId, lifecycleState: 'stored', expiresAt: { not: null } },
      select: { id: true, expiresAt: true },
    });
    return new Map(objects.map((object) => [object.id, object.expiresAt!]));
  }

  async findConfirmedReceiptEvidence(input: { eventId: string; receiptId: string; objectId: string }): Promise<StoredReceiptEvidence | null> {
    const object = await this.prisma.opsStoredObject.findFirst({
      where: { id: input.objectId, eventId: input.eventId, usage: 'payment_receipt_evidence', ownerRecordType: 'payment_receipt', ownerRecordId: input.receiptId, lifecycleState: 'stored', deletedAt: null },
    });
    return object ? receiptEvidenceOf(object) : null;
  }

  async describeReceiptEvidence(objectIds: string[]): Promise<Map<string, StoredReceiptEvidence>> {
    if (objectIds.length === 0) return new Map();
    const objects = await this.prisma.opsStoredObject.findMany({
      where: { id: { in: objectIds }, usage: 'payment_receipt_evidence', lifecycleState: 'stored', deletedAt: null },
      take: RECEIPT_EVIDENCE_LOOKUP_LIMIT,
    });
    return new Map(objects.map((object) => [object.id, receiptEvidenceOf(object)]));
  }

  /** Verifies attachments for a send under the thread lock: the stored row, its owner, and its uploader. */
  async findStoredCommunicationAttachments(input: { objectIds: string[]; context?: PrismTransactionContext }): Promise<Map<string, StoredCommunicationAttachmentRecord>> {
    if (!input.objectIds.length) return new Map();
    const rows = await this.database(input.context).opsStoredObject.findMany({ where: { id: { in: input.objectIds } }, take: input.objectIds.length });
    return new Map(rows.map((row) => [row.id, {
      id: row.id, eventId: row.eventId, ownerRecordType: row.ownerRecordType, ownerRecordId: row.ownerRecordId, usage: row.usage,
      lifecycleState: row.lifecycleState, uploaderActorId: row.uploaderActorId, fileName: row.originalFileName, contentType: row.contentType, byteSize: row.declaredByteSize,
    }]));
  }

  /** Display facts for attachments that are stored and not deleted; a removed or unfinished file is absent. */
  async describeCommunicationAttachments(objectIds: string[]): Promise<Map<string, StoredCommunicationAttachment>> {
    if (!objectIds.length) return new Map();
    const rows = await this.prisma.opsStoredObject.findMany({
      where: { id: { in: objectIds }, usage: 'communication_attachment', lifecycleState: 'stored', deletedAt: null },
      take: objectIds.length,
    });
    return new Map(rows.map((row) => [row.id, { id: row.id, fileName: row.originalFileName, contentType: row.contentType, byteSize: row.declaredByteSize }]));
  }

  async describeEventLibraryFiles(eventId: string, objectIds: string[]): Promise<Map<string, QuoteRequestFile>> {
    if (!objectIds.length) return new Map();
    const rows = await this.prisma.opsStoredObject.findMany({
      where: { id: { in: objectIds }, ...eventLibraryFile(eventId) },
      // QUERY_AUDIT_ALLOW_BOUNDED_TAKE: one row per requested id; a quote request carries at most QUOTE_REQUEST_FILE_LIMIT.
      take: objectIds.length,
    });
    return new Map(rows.map((row) => [row.id, quoteRequestFileOf(row)]));
  }

  async readEventLibraryFile(eventId: string, objectId: string): Promise<{ file: QuoteRequestFile; bytes: Uint8Array } | null> {
    const object = await this.prisma.opsStoredObject.findFirst({ where: { id: objectId, ...eventLibraryFile(eventId) } });
    return object ? { file: quoteRequestFileOf(object), bytes: await this.readProviderBytes(object) } : null;
  }

  async requestUpload(input: StorageServiceRequest): Promise<StorageRequestResult> {
    if (input.usage === 'event_game_media') {
      throw new ForbiddenException('Game media uploads must use the game-scoped route');
    }
    if (input.usage === 'guest_feedback_media') {
      throw new ForbiddenException('Guest feedback media must use the guest feedback route');
    }
    return this.requestUploadThroughOwnerCapability(input);
  }

  async storeGuestFeedbackMedia(input: { eventId: string; fileName: string; contentType: string; bytes: Uint8Array }): Promise<GuestFeedbackMediaReference> {
    if (!this.adapter) throw new ServiceUnavailableException('Storage provider is not configured');
    const usage = 'guest_feedback_media' as const;
    const checksumSha256 = createHash('sha256').update(input.bytes).digest('hex');
    const declaration = this.validation.validateBytes({ fileName: input.fileName, contentType: input.contentType, byteSize: input.bytes.byteLength, usage, checksumSha256 }, input.bytes);
    const actor: ResolvedEventOpsActor = { id: `guest-code:${input.eventId}`, role: OpsUserRole.Guest, name: 'Event guest', eventId: input.eventId, explicit: false, verified: true };
    const objectId = `obj_${randomUUID()}`;
    const request: StorageServiceRequest = {
      eventId: input.eventId, ownerRecordType: 'event', ownerRecordId: input.eventId, logicalTarget: `guest-feedback:${objectId}`, usage,
      fileName: declaration.fileName, contentType: declaration.contentType, declaredByteSize: declaration.byteSize, checksumSha256: declaration.checksumSha256, actor,
    };
    const providerObjectKey = this.providerObjectKey(input.eventId, usage, objectId, declaration.fileName);
    const location = await this.requestLocation(this.adapterRequestForDeclaration(request, declaration, objectId, providerObjectKey, null));
    if (!location) throw new ServiceUnavailableException('Storage provider could not issue an upload location');
    await this.createRequest(request, declaration, objectId, location);
    await this.writeProviderBytes(location, declaration.contentType, input.bytes);
    const requested = await this.prisma.opsStoredObject.findUniqueOrThrow({ where: { id: objectId } });
    const confirmation = await this.confirmWithAdapter(requested, { objectId, checksumSha256, byteSize: declaration.byteSize, bytes: input.bytes, actor });
    await this.persistStored(requested, confirmation, actor);
    return { id: objectId, originalFileName: declaration.fileName, contentType: declaration.contentType, byteSize: declaration.byteSize };
  }

  async findStoredGuestFeedbackMedia(input: { eventId: string; objectId: string }): Promise<GuestFeedbackMediaReference | null> {
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (object?.eventId !== input.eventId || object.usage !== 'guest_feedback_media' || object.ownerRecordType !== 'event' || object.lifecycleState !== 'stored') return null;
    return { id: object.id, originalFileName: object.originalFileName, contentType: object.contentType, byteSize: object.declaredByteSize };
  }

  /** Privacy erasure: a feedback item's stored media goes with it. A provider failure fails the erasure so it can be retried. */
  async eraseGuestFeedbackMedia(objectIds: string[], transaction: Prisma.TransactionClient): Promise<number> {
    if (objectIds.length === 0) return 0;
    const objects = await transaction.opsStoredObject.findMany({ where: { id: { in: objectIds }, usage: 'guest_feedback_media', lifecycleState: { not: 'deleted' } } });
    if (objects.length === 0) return 0;
    const adapter = this.adapter;
    if (!adapter) throw new ServiceUnavailableException('Storage provider is not configured');
    await transaction.opsStoredObject.updateMany({
      where: { id: { in: objects.map((object) => object.id) } },
      data: { lifecycleState: 'deleted', deletedAt: new Date(), originalFileName: '[redacted by privacy request]' },
    });
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: provider deletes only (no queries), bounded by the media of one feedback item (photo and video).
    for (const object of objects) {
      if (object.providerObjectKey) await adapter.deleteObject({ objectId: object.id, providerObjectKey: object.providerObjectKey });
    }
    return objects.length;
  }

  /** Server-side upload for guest media: local adapters take the bytes directly, providers get an HTTP PUT. */
  private async writeProviderBytes(location: StorageUploadLocation, contentType: string, bytes: Uint8Array) {
    if (location.uploadUrl.startsWith('localfs://') || location.uploadUrl.startsWith('prismapi://')) {
      if (!this.adapter?.writeAuthorizedUpload) throw new ServiceUnavailableException('This storage provider requires a direct HTTP upload');
      await this.adapter.writeAuthorizedUpload(location.uploadUrl, location.providerObjectKey, contentType, bytes);
      return;
    }
    const response = await fetch(location.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: Buffer.from(bytes) });
    if (!response.ok) throw new ServiceUnavailableException('Storage provider rejected the upload');
  }

  private async requestUploadThroughOwnerCapability(
    input: StorageServiceRequest,
  ): Promise<StorageRequestResult> {
    this.assertEventGameLobbyLogoOwner(input);
    this.assertSupportedOwner(input.ownerRecordType, input.usage);
    const prisma = this.database(input.context);
    input = { ...input, actor: await this.authorizeEvent(input.eventId, input.actor, input.usage, 'request storage upload') };
    await this.assertUploadOwner(input);
    const declaration = this.declaration(input);
    const objectId = `obj_${randomUUID()}`;
    const providerObjectKey = this.providerObjectKey(input.eventId, input.usage, objectId, declaration.fileName);
    const existing = await this.findExisting(input, input.context);
    if (existing) {
      this.assertSameLogicalContent(existing, input, declaration);
      await this.assertCanAccessObject(input.actor, existing, 'reuse storage upload');
    }
    if (existing?.lifecycleState === 'stored') return { status: 'stored', object: this.mapObject(existing) };
    if (!this.adapter) return this.recordUnavailable(input, declaration, objectId, providerObjectKey);
    const adapterInput = this.adapterRequestForDeclaration(input, declaration, objectId, providerObjectKey, existing);
    const location = await this.requestLocation(adapterInput);
    if (!location) return this.recordUnavailable(input, declaration, objectId, providerObjectKey, 'Storage provider could not issue an upload location');
    if (existing) return this.resumeRequest(existing, location, input.context);
    return this.createRequest(input, declaration, objectId, location);
  }

  async requestEventGameLobbyLogoUpload(input: StorageServiceRequest): Promise<PrismEventGameLobbyLogoUploadTicket> {
    this.assertEventGameLobbyLogoOwner(input);
    if (input.ownerRecordType !== 'event_game_lobby' || input.usage !== 'event_game_branding') {
      throw new BadRequestException('Lobby logo storage must stay scoped to its event lobby');
    }
    const result = await this.requestUpload(input);
    if (result.status === 'stored') {
      return { objectId: result.object.id, uploadUrl: null, expiresAt: null, alreadyStored: true };
    }
    if (result.status === 'ready') {
      return {
        objectId: result.object.id,
        uploadUrl: result.location.uploadUrl,
        expiresAt: result.location.expiresAt.toISOString(),
        alreadyStored: false,
      };
    }
    throw new ServiceUnavailableException('Event game lobby logo storage is not available');
  }

  async requestEventGameMediaUpload(input: {
    eventId: string;
    gameId: string;
    fileName: string;
    contentType: string;
    declaredByteSize: number;
    checksumSha256: string;
    idempotencyKey: string;
    actor: ResolvedEventOpsActor;
    context?: PrismTransactionContext;
  }): Promise<PrismEventGameMediaUploadTicket> {
    const result = await this.requestUploadThroughOwnerCapability({
      eventId: input.eventId,
      ownerRecordType: 'event_game_definition',
      ownerRecordId: input.gameId,
      logicalTarget: `game-media:${input.gameId}:${input.idempotencyKey}`,
      usage: 'event_game_media',
      fileName: input.fileName,
      contentType: input.contentType,
      declaredByteSize: input.declaredByteSize,
      checksumSha256: input.checksumSha256,
      idempotencyKey: input.idempotencyKey,
      actor: input.actor,
      context: input.context,
    });
    if (result.status === 'stored') {
      return { objectId: result.object.id, uploadUrl: null, expiresAt: null, alreadyStored: true };
    }
    if (result.status === 'ready') {
      return {
        objectId: result.object.id,
        uploadUrl: result.location.uploadUrl,
        expiresAt: result.location.expiresAt.toISOString(),
        alreadyStored: false,
      };
    }
    throw new ServiceUnavailableException('Event game media storage is not available');
  }

  async confirmUpload(input: StorageServiceConfirmation): Promise<PrismStoredObject> {
    const existing = await this.database(input.context).opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (existing?.usage === 'event_game_media') {
      throw new ForbiddenException('Game media uploads must use the game-scoped route');
    }
    if (existing?.usage === 'guest_feedback_media') {
      throw new ForbiddenException('Guest feedback media must use the guest feedback route');
    }
    return this.confirmUploadThroughOwnerCapability(input);
  }

  private async confirmUploadThroughOwnerCapability(
    input: StorageServiceConfirmation,
  ): Promise<PrismStoredObject> {
    const prisma = this.database(input.context);
    const current = await prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!current) throw new NotFoundException('Stored object not found');
    this.assertEventGameLobbyLogoOwner({
      eventId: current.eventId,
      ownerRecordType: current.ownerRecordType,
      ownerRecordId: current.ownerRecordId,
      logicalTarget: current.logicalTarget,
      usage: current.usage as StorageUsage,
    });
    this.assertSupportedOwner(current.ownerRecordType, current.usage);
    input = { ...input, actor: await this.authorizeEvent(current.eventId, input.actor, current.usage as StorageServiceRequest['usage'], 'confirm storage upload') };
    await this.assertCanAccessObject(input.actor, current, 'confirm storage upload');
    await this.assertConversationUploader(input.actor, current, 'confirm storage upload');
    if (current.lifecycleState === 'stored') return this.confirmAlreadyStored(current, input);
    if (current.lifecycleState !== 'requested') throw new ConflictException('Only a requested upload can be confirmed');
    this.assertConfirmationDeclaration(current, input);
    const confirmation = await this.confirmWithAdapter(current, input);
    return this.persistStored(current, confirmation, input.actor, input.context);
  }

  async confirmEventGameLobbyLogoUpload(
    input: StorageServiceConfirmation & { eventId: string },
  ): Promise<PrismStoredObject> {
    const object = await this.database(input.context).opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object
      || object.eventId !== input.eventId
      || object.ownerRecordType !== 'event_game_lobby'
      || object.ownerRecordId !== input.eventId
      || object.usage !== 'event_game_branding'
      || !object.logicalTarget.startsWith('lobby-logo:')) {
      throw new NotFoundException('Stored object not found');
    }
    return this.confirmUpload(input);
  }

  async confirmEventGameMediaUpload(input: StorageServiceConfirmation & { eventId: string; gameId: string }): Promise<PrismStoredObject> {
    const object = await this.database(input.context).opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object
      || object.eventId !== input.eventId
      || object.ownerRecordType !== 'event_game_definition'
      || object.ownerRecordId !== input.gameId
      || object.usage !== 'event_game_media'
      || !object.logicalTarget.startsWith('game-media:')) {
      throw new NotFoundException('Stored object not found');
    }
    return this.confirmUploadThroughOwnerCapability(input);
  }

  private declaration(input: StorageServiceRequest) {
    return this.validation.validateDeclaration({ fileName: input.fileName, contentType: input.contentType, byteSize: input.declaredByteSize, usage: input.usage, checksumSha256: input.checksumSha256 });
  }

  private adapterRequestForDeclaration(input: StorageServiceRequest, declaration: ReturnType<StorageValidationService['validateDeclaration']>, objectId: string, providerObjectKey: string, existing: OpsStoredObject | null): StorageAdapterRequest {
    return {
      objectId: existing?.id ?? objectId,
      eventId: input.eventId,
      usage: input.usage,
      contentType: declaration.contentType,
      byteSize: declaration.byteSize,
      checksumSha256: declaration.checksumSha256,
      providerObjectKey: existing?.lifecycleState === 'requested' && existing.providerObjectKey ? existing.providerObjectKey : providerObjectKey,
    };
  }

  private async requestLocation(adapterInput: StorageAdapterRequest) {
    try {
      return await this.adapter?.requestUploadLocation(adapterInput) ?? null;
    } catch {
      return null;
    }
  }

  private async recordUnavailable(input: StorageServiceRequest, declaration: ReturnType<StorageValidationService['validateDeclaration']>, objectId: string, providerObjectKey: string, reason = 'Storage provider is not configured'): Promise<StorageRequestResult> {
    const object = this.mapObject(await this.persistFailedRequest(input, declaration, objectId, providerObjectKey, reason, input.context));
    return { status: 'failed', object, reason };
  }

  private async resumeRequest(existing: OpsStoredObject, location: StorageUploadLocation, context?: PrismTransactionContext): Promise<StorageRequestResult> {
    return this.withWritableEventLock(existing.eventId, async (prisma) => {
      const current = await prisma.opsStoredObject.findUnique({ where: { id: existing.id } });
      if (!current) throw new NotFoundException('Stored object not found');
      if (current.lifecycleState === 'stored') return { status: 'stored', object: this.mapObject(current) };
      if (current.lifecycleState === 'requested') {
        if (current.providerObjectKey !== location.providerObjectKey || current.providerName !== location.providerName) {
          throw new ConflictException('Upload request changed while preparing storage authorization; retry');
        }
        return { status: 'ready', object: this.mapObject(current), location };
      }
      // An upload that never finished may have been cleaned up; retrying it starts the same request again.
      const abandoned = current.lifecycleState === 'deleted' && !current.storedAt;
      if (current.lifecycleState !== 'failed' && !abandoned) throw new ConflictException('Only a failed storage request can be resumed');
      const replaced = await prisma.opsStoredObject.update({ where: { id: current.id }, data: { lifecycleState: 'requested', providerName: location.providerName, providerObjectKey: location.providerObjectKey, failureReason: null, failedAt: null, deletedAt: null, requestedAt: new Date() } });
      return { status: 'ready', object: this.mapObject(replaced), location };
    }, context);
  }

  private async createRequest(input: StorageServiceRequest, declaration: ReturnType<StorageValidationService['validateDeclaration']>, objectId: string, location: StorageUploadLocation): Promise<StorageRequestResult> {
    try {
      const object = await this.withWritableEventLock(input.eventId, (lockedPrisma) => lockedPrisma.opsStoredObject.create({
        data: {
          id: objectId, eventId: input.eventId, ownerRecordType: input.ownerRecordType, ownerRecordId: input.ownerRecordId,
          usage: input.usage, logicalTarget: input.logicalTarget, originalFileName: declaration.fileName,
          contentType: declaration.contentType, declaredByteSize: declaration.byteSize, checksumSha256: declaration.checksumSha256,
          uploaderActorId: input.actor.id ?? 'unknown', uploaderActorRole: input.actor.role, lifecycleState: 'requested',
          providerName: location.providerName, providerObjectKey: location.providerObjectKey, idempotencyKey: input.idempotencyKey ?? null,
        },
      }), input.context);
      return { status: 'ready', object: this.mapObject(object), location };
    } catch (error) {
      const race = await this.findExisting(input, input.context);
      if (!race) throw error;
      this.assertSameLogicalContent(race, input, declaration);
      await this.assertCanAccessObject(input.actor, race, 'reuse storage upload');
      if (race.lifecycleState === 'stored') return { status: 'stored', object: this.mapObject(race) };
      const raceLocation = await this.requestLocation(this.adapterRequest(race));
      if (!raceLocation) throw new ServiceUnavailableException('Storage provider could not issue an upload location for the existing object');
      return this.resumeRequest(race, raceLocation, input.context);
    }
  }

  async issueDownloadAuthorization(input: StorageServiceDownload): Promise<PrismStorageDownloadAuthorization> {
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object) throw new NotFoundException('Stored object not found');
    if (object.usage === 'event_game_media' || object.usage === 'event_game_branding') {
      throw new ForbiddenException('Event game media requires an approved game access path');
    }
    this.assertSupportedOwner(object.ownerRecordType, object.usage);
    input = { ...input, actor: await this.authorizeEvent(object.eventId, input.actor, object.usage as StorageServiceRequest['usage'], 'download storage object') };
    await this.assertBillingStatementSent(input.actor, object);
    await this.assertCanDownload(input.actor, object, 'download storage object');
    if (object.lifecycleState === 'deleted') throw new NotFoundException('Stored object not found');
    if (object.lifecycleState !== 'stored' || !object.providerObjectKey || !this.adapter) {
      throw new ServiceUnavailableException(object.lifecycleState === 'stored' ? 'Storage provider is not configured' : 'Stored object is not available');
    }
    const authorization = await this.adapter.issueDownloadAuthorization(this.adapterRequest(object));
    await this.auditStorageAction(input.actor, object, 'Issued file download authorization', AuditActionType.General, 'download_authorized', {
      expiresAt: authorization.expiresAt.toISOString(),
    });
    return {
      ...authorization,
      expiresAt: authorization.expiresAt.toISOString(),
      fileName: object.originalFileName,
      contentType: object.contentType,
      byteSize: object.declaredByteSize,
    };
  }

  async writeAuthorizedUpload(input: StorageServiceByteUpload): Promise<void> {
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object) throw new NotFoundException('Stored object not found');
    input = { ...input, actor: await this.authorizeEvent(object.eventId, input.actor, object.usage as StorageServiceRequest['usage'], 'confirm storage upload') };
    await this.assertCanAccessObject(input.actor, object, 'write storage bytes');
    await this.assertConversationUploader(input.actor, object, 'write storage bytes');
    if (object.lifecycleState !== 'requested') throw new ConflictException('Only a requested upload can receive bytes');
    if (!this.adapter?.writeAuthorizedUpload) throw new ServiceUnavailableException('This storage provider requires a direct HTTP upload');
    const usage = object.usage as StorageServiceRequest['usage'];
    const declaration = this.validation.validateBytes({
      fileName: object.originalFileName,
      contentType: object.contentType,
      byteSize: object.declaredByteSize,
      usage,
      checksumSha256: object.checksumSha256,
    }, input.bytes);
    const validAuthorization = typeof input.uploadUrl === 'string' && (input.uploadUrl.startsWith('localfs://upload/') || input.uploadUrl === `prismapi://upload/${object.id}`);
    if (!validAuthorization) throw new ForbiddenException('Upload authorization is invalid');
    await this.adapter.writeAuthorizedUpload(input.uploadUrl, object.providerObjectKey ?? '', object.contentType, input.bytes);
    // Persist the checksum-bound metadata declaration before the later confirmation call.
    if (declaration.checksumSha256 !== object.checksumSha256) throw new ConflictException('Uploaded bytes do not match the declaration');
  }

  async readAuthorizedDownload(input: StorageServiceByteDownload): Promise<Uint8Array> {
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object) throw new NotFoundException('Stored object not found');
    input = { ...input, actor: await this.authorizeEvent(object.eventId, input.actor, object.usage as StorageServiceRequest['usage'], 'download storage object') };
    await this.assertBillingStatementSent(input.actor, object);
    await this.assertCanDownload(input.actor, object, 'download storage object');
    if (object.lifecycleState === 'deleted') throw new NotFoundException('Stored object not found');
    if (object.lifecycleState !== 'stored' || !this.adapter?.readAuthorizedDownload) {
      throw new ServiceUnavailableException(object.lifecycleState === 'stored' ? 'This storage provider requires a direct HTTP download' : 'Stored object is not available');
    }
    if (typeof input.downloadUrl !== 'string' || !input.downloadUrl.startsWith('localfs://download/')) throw new ForbiddenException('Download authorization is invalid');
    const bytes = await this.adapter.readAuthorizedDownload(input.downloadUrl, object.providerObjectKey ?? '');
    this.validation.validateBytes({
      fileName: object.originalFileName,
      contentType: object.contentType,
      byteSize: object.declaredByteSize,
      usage: object.usage as StorageServiceRequest['usage'],
      checksumSha256: object.checksumSha256,
    }, bytes);
    return bytes;
  }

  async validateEventGameMediaReferences(
    input: { eventId: string; gameId: string; objectIds: string[] },
    context?: PrismTransactionContext,
  ): Promise<void> {
    if (input.objectIds.length === 0) return;
    const objectIds = new Set(input.objectIds);
    if (objectIds.size !== input.objectIds.length) {
      throw new NotFoundException('Game media objects are unavailable for this game');
    }

    const objects = await this.database(context).opsStoredObject.findMany({
      where: {
        id: { in: [...objectIds] },
        eventId: input.eventId,
        ownerRecordType: 'event_game_definition',
        ownerRecordId: input.gameId,
        usage: 'event_game_media',
        lifecycleState: 'stored',
      },
    });
    if (objects.length !== objectIds.size) {
      throw new NotFoundException('Game media objects are unavailable for this game');
    }
    for (const object of objects) {
      if (!objectIds.has(object.id)) {
        throw new NotFoundException('Game media objects are unavailable for this game');
      }
      this.assertEventGameMediaObject(object, input);
    }
  }

  /** An image held in this event's files can be the event's cover: stored, an image, and not deleted. */
  async validateEventCoverReference(input: { eventId: string; objectId: string }, context?: PrismTransactionContext): Promise<void> {
    const object = await this.database(context).opsStoredObject.findUnique({ where: { id: input.objectId } });
    this.assertEventCoverObject(object, input.eventId);
  }

  /**
   * The event's cover image for anyone who can read the event: its client, its booked suppliers, its assigned
   * coordinators and PMCM. The cover is shared on purpose, so this does not apply the file's own visibility.
   */
  async issueEventCoverDownloadAuthorization(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismEventGameMediaAuthorization> {
    const object = await this.authorizedEventCover(eventId, actor);
    if (!this.adapter) throw new ServiceUnavailableException('Storage provider is not configured');
    const authorization = await this.adapter.issueDownloadAuthorization(this.adapterRequest(object));
    return { downloadUrl: authorization.downloadUrl, expiresAt: authorization.expiresAt.toISOString() };
  }

  /**
   * The cover's bytes from a local file-system provider, whose download address is not a public link. The reader must
   * hold the authorization the cover route issued; the same event-read rule applies, not the file's own visibility.
   */
  async readEventCoverContent(eventId: string, downloadUrl: string, actor: ResolvedEventOpsActor): Promise<{ bytes: Uint8Array; contentType: string }> {
    const object = await this.authorizedEventCover(eventId, actor);
    if (!this.adapter?.readAuthorizedDownload) throw new ServiceUnavailableException('This storage provider requires a direct HTTP download');
    if (typeof downloadUrl !== 'string' || !downloadUrl.startsWith('localfs://download/')) throw new ForbiddenException('Download authorization is invalid');
    const bytes = await this.adapter.readAuthorizedDownload(downloadUrl, object.providerObjectKey ?? '');
    return { bytes, contentType: object.contentType };
  }

  /** The event's cover object, once the reader is shown to be able to read the event. */
  private async authorizedEventCover(eventId: string, actor: ResolvedEventOpsActor): Promise<OpsStoredObject> {
    await this.requireActorEventScope(actor, eventId, 'event cover');
    const event = await this.findEvent(eventId);
    const scoped = resolveFileEventScope(actor, event);
    await this.accessPolicy.requireCanReadEvent(scoped.actor, event, 'event cover', scoped.scope);
    if (!event.coverObjectId) throw new NotFoundException('This event has no cover image');
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: event.coverObjectId } });
    this.assertEventCoverObject(object, eventId);
    return object;
  }

  private assertEventCoverObject(object: OpsStoredObject | null, eventId: string): asserts object is OpsStoredObject {
    if (!object || object.eventId !== eventId || object.lifecycleState !== 'stored' || !object.providerObjectKey) {
      throw new NotFoundException('Cover image is unavailable for this event');
    }
    if (!object.contentType.startsWith('image/')) throw new BadRequestException('Choose an image file as the cover');
  }

  async issueEventGameMediaDownloadAuthorization(
    input: { eventId: string; gameId: string; objectId: string },
    context?: PrismTransactionContext,
  ): Promise<PrismEventGameMediaAuthorization> {
    const object = await this.database(context).opsStoredObject.findUnique({
      where: { id: input.objectId },
    });
    if (!object) throw new NotFoundException('Game media objects are unavailable for this game');
    this.assertEventGameMediaObject(object, input);
    if (!this.adapter) throw new ServiceUnavailableException('Storage provider is not configured');

    const authorization = await this.adapter.issueDownloadAuthorization(this.adapterRequest(object));
    return {
      downloadUrl: authorization.downloadUrl,
      expiresAt: authorization.expiresAt.toISOString(),
    };
  }

  async validateEventGameLobbyLogoReference(
    input: { eventId: string; objectId: string },
    context?: PrismTransactionContext,
  ): Promise<void> {
    const object = await this.database(context).opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object) throw new NotFoundException('Event lobby logo is unavailable');
    this.assertEventGameLobbyLogoObject(object, input);
  }

  async issueEventGameLobbyLogoDownloadAuthorization(
    input: { eventId: string; objectId: string },
    context?: PrismTransactionContext,
  ): Promise<PrismEventGameMediaAuthorization> {
    const object = await this.database(context).opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object) throw new NotFoundException('Event lobby logo is unavailable');
    this.assertEventGameLobbyLogoObject(object, input);
    if (!this.adapter) throw new ServiceUnavailableException('Storage provider is not configured');
    const authorization = await this.adapter.issueDownloadAuthorization(this.adapterRequest(object));
    return { downloadUrl: authorization.downloadUrl, expiresAt: authorization.expiresAt.toISOString() };
  }

  private assertEventGameLobbyLogoObject(
    object: OpsStoredObject,
    scope: { eventId: string; objectId: string },
  ): void {
    const validScope = object.id === scope.objectId
      && object.eventId === scope.eventId
      && object.ownerRecordType === 'event_game_lobby'
      && object.ownerRecordId === scope.eventId
      && object.usage === 'event_game_branding';
    if (!validScope || object.lifecycleState !== 'stored' || Boolean(object.deletedAt) || !object.providerObjectKey) {
      throw new NotFoundException('Event lobby logo is unavailable');
    }
    try {
      this.validation.validateDeclaration({
        fileName: object.originalFileName,
        contentType: object.contentType,
        byteSize: object.declaredByteSize,
        usage: 'event_game_branding',
        checksumSha256: object.checksumSha256,
      });
    } catch {
      throw new NotFoundException('Event lobby logo is unavailable');
    }
  }

  private assertEventGameLobbyLogoOwner(input: Pick<StorageServiceRequest, 'eventId' | 'ownerRecordType' | 'ownerRecordId' | 'logicalTarget' | 'usage'>) {
    if (input.ownerRecordType !== 'event_game_lobby' && input.usage !== 'event_game_branding') return;
    if (input.ownerRecordType !== 'event_game_lobby'
      || input.usage !== 'event_game_branding'
      || input.ownerRecordId !== input.eventId
      || !input.logicalTarget.startsWith('lobby-logo:')) {
      throw new BadRequestException('Lobby logo storage must stay scoped to its event lobby');
    }
  }

  private assertEventGameMediaObject(
    object: OpsStoredObject,
    scope: { eventId: string; gameId: string; objectId?: string },
  ): void {
    if (this.hasInvalidEventGameMediaScope(object, scope) || this.isUnavailableEventGameMedia(object)) {
      throw new NotFoundException('Game media objects are unavailable for this game');
    }
    try {
      this.validation.validateDeclaration({
        fileName: object.originalFileName,
        contentType: object.contentType,
        byteSize: object.declaredByteSize,
        usage: 'event_game_media',
        checksumSha256: object.checksumSha256,
      });
    } catch {
      throw new NotFoundException('Game media objects are unavailable for this game');
    }
  }

  private hasInvalidEventGameMediaScope(
    object: OpsStoredObject,
    scope: { eventId: string; gameId: string; objectId?: string },
  ): boolean {
    const wrongOwner = object.ownerRecordType !== 'event_game_definition' || object.ownerRecordId !== scope.gameId;
    return (scope.objectId !== undefined && object.id !== scope.objectId)
      || object.eventId !== scope.eventId
      || wrongOwner
      || object.usage !== 'event_game_media';
  }

  private isUnavailableEventGameMedia(object: OpsStoredObject): boolean {
    return object.lifecycleState !== 'stored' || Boolean(object.deletedAt) || !object.providerObjectKey;
  }

  /** Returns the event file hub metadata after applying the same event and role policy as downloads. */
  async listEventObjects(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismStoredObject[]> {
    const event = await this.findEvent(eventId);
    await this.requireActorEventScope(actor, eventId, 'list event documents');
    const scoped = resolveFileEventScope(actor, event);
    actor = scoped.actor;
    await this.accessPolicy.requireCanReadEvent(actor, event, 'list event documents', scoped.scope);
    // The cap applies to what this actor may see: files the actor cannot see (guest photos, other suppliers' papers)
    // are filtered page by page, so they never push the actor's own older files, such as the contract, off the list.
    const permitted: OpsStoredObject[] = [];
    let cursor: { createdAt: Date; id: string } | null = null;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: pages of EVENT_FILE_PAGE rows, at most EVENT_FILE_MAX_PAGES per listing.
    for (let page = 0; page < EVENT_FILE_MAX_PAGES && permitted.length < EVENT_FILE_LIST_LIMIT; page += 1) {
      const objects: OpsStoredObject[] = await this.prisma.opsStoredObject.findMany({
        where: {
          eventId,
          lifecycleState: { in: ['requested', 'stored', 'failed'] },
          ...(cursor ? { OR: [{ createdAt: { lt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] } : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        take: EVENT_FILE_PAGE,
      });
      const contextFor = await this.readAccessContexts(actor, eventId, objects);
      permitted.push(...objects.filter((object) => canListStoredObject(actor, object, contextFor(object))));
      if (objects.length < EVENT_FILE_PAGE) break;
      const last = objects[objects.length - 1]!;
      cursor = { createdAt: last.createdAt, id: last.id };
    }
    return permitted.slice(0, EVENT_FILE_LIST_LIMIT).map((object) => this.presentForActor(actor, this.mapObject(object)));
  }

  /** Provider keys, uploader ids, and failure detail stay with PMCM. */
  private presentForActor(actor: ResolvedEventOpsActor, mapped: PrismStoredObject): PrismStoredObject {
    if (actor.role === OpsUserRole.PmcmAdmin || actor.role === OpsUserRole.System) return mapped;
    const { uploaderActorId: _uploader, providerName: _provider, providerObjectKey: _key, failureReason: _failure, ...visible } = mapped;
    return visible;
  }

  /**
   * The signed-in client's stored files across their own events, matching a file name (newest first). Each event is
   * read through the same rules as its own file list, so requirement visibility and unsent billing still apply.
   */
  async searchClientObjects(actor: ResolvedEventOpsActor, query: string): Promise<PrismStoredObject[]> {
    await this.accessPolicy.requireActorRole(actor, [OpsUserRole.Client], 'search client files');
    if (!this.platformReferences) throw new ServiceUnavailableException('Event access read model is unavailable');
    const owned = await this.platformReferences.findClientEventIds(actor.email ?? '');
    const eventIds = actor.eventId ? owned.filter((eventId) => eventId === actor.eventId) : owned;
    const needle = query.trim().toLowerCase();
    const matches: PrismStoredObject[] = [];
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: bounded by the read model's cap on a client's events; each event keeps its own read rules.
    for (const eventId of eventIds) {
      const objects = await this.listEventObjects(eventId, actor);
      matches.push(...objects.filter((object) => object.lifecycleState === 'stored' && object.originalFileName.toLowerCase().includes(needle)));
    }
    return matches.sort((left, right) => String(right.storedAt ?? '').localeCompare(String(left.storedAt ?? ''))).slice(0, CLIENT_FILE_SEARCH_LIMIT);
  }

  /**
   * Copies a stored file the actor may download into another event as a new client document. The source passes the
   * download checks and the copy passes the same checks, validation and idempotency as a client upload to that
   * event; the server moves the bytes, so nothing passes through the browser.
   */
  async copyToClientEvent(input: { sourceObjectId: string; eventId: string; logicalTarget: string; actor: ResolvedEventOpsActor }): Promise<PrismStoredObject> {
    const source = await this.authorizeCopySource(input.sourceObjectId, input.actor);
    return this.copyStoredObject(source, {
      eventId: input.eventId, ownerRecordType: 'event', ownerRecordId: input.eventId, logicalTarget: input.logicalTarget, usage: 'client_document', actor: input.actor,
    }, { auditAction: 'Copied file from another event', keepExpiry: true });
  }

  /**
   * Attaches a stored file of the same event to a conversation as a new conversation-owned copy. The source needs the
   * download check; the copy needs the upload check for an active member of an open conversation. Bytes stay server-side.
   */
  async copyToThread(input: { sourceObjectId: string; threadId: string; actor: ResolvedEventOpsActor }): Promise<PrismStoredObject> {
    const source = await this.authorizeCopySource(input.sourceObjectId, input.actor);
    return this.copyStoredObject(source, {
      eventId: source.eventId, ownerRecordType: 'communication_thread', ownerRecordId: input.threadId,
      logicalTarget: `communication-attachment:${input.threadId}:${randomUUID()}`, usage: 'communication_attachment', actor: input.actor,
    }, { auditAction: 'Copied file into a conversation', keepExpiry: false });
  }

  private async authorizeCopySource(sourceObjectId: string, actor: ResolvedEventOpsActor): Promise<OpsStoredObject> {
    const source = await this.prisma.opsStoredObject.findUnique({ where: { id: sourceObjectId } });
    if (!source || source.lifecycleState !== 'stored') throw new NotFoundException('Stored object not found');
    this.assertSupportedOwner(source.ownerRecordType, source.usage);
    const reader = await this.authorizeEvent(source.eventId, actor, source.usage as StorageServiceRequest['usage'], 'download storage object');
    await this.assertBillingStatementSent(reader, source);
    await this.assertCanDownload(reader, source, 'copy storage object');
    return source;
  }

  /** The copy goes through the normal upload request, so the target's own rules apply to it, and the bytes move server-side. */
  private async copyStoredObject(
    source: OpsStoredObject,
    target: Pick<StorageServiceRequest, 'eventId' | 'ownerRecordType' | 'ownerRecordId' | 'logicalTarget' | 'usage' | 'actor'>,
    options: { auditAction: string; keepExpiry: boolean },
  ): Promise<PrismStoredObject> {
    const requested = await this.requestUploadThroughOwnerCapability({
      ...target, fileName: source.originalFileName, contentType: source.contentType, declaredByteSize: source.declaredByteSize, checksumSha256: source.checksumSha256,
    });
    if (requested.status === 'stored') return this.presentForActor(target.actor, requested.object);
    if (requested.status === 'failed') throw new ServiceUnavailableException(requested.reason);
    const bytes = await this.readProviderBytes(source);
    await this.writeProviderBytes(requested.location, source.contentType, bytes);
    // A client copy is the same document, so it stays valid only as long as the original.
    const copy = options.keepExpiry && source.expiresAt
      ? await this.prisma.opsStoredObject.update({ where: { id: requested.object.id }, data: { expiresAt: source.expiresAt } })
      : await this.prisma.opsStoredObject.findUniqueOrThrow({ where: { id: requested.object.id } });
    const confirmation = await this.confirmWithAdapter(copy, { objectId: copy.id, checksumSha256: source.checksumSha256, byteSize: source.declaredByteSize, bytes, actor: target.actor });
    const stored = await this.persistStored(copy, confirmation, target.actor);
    await this.auditStorageAction(target.actor, copy, options.auditAction, AuditActionType.Upload, 'copied', { sourceObjectId: source.id, sourceEventId: source.eventId });
    return this.presentForActor(target.actor, stored);
  }

  /**
   * Sets or clears the last day a stored document is valid. PMCM may date any file on an event it can read; anyone
   * else only a file they uploaded themselves, on an event they can still read.
   */
  async setObjectExpiry(input: { objectId: string; expiresAt: string | null; actor: ResolvedEventOpsActor }): Promise<PrismStoredObject> {
    const object = await this.prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object || object.lifecycleState !== 'stored') throw new NotFoundException('Stored object not found');
    this.assertSupportedOwner(object.ownerRecordType, object.usage);
    await this.requireActorEventScope(input.actor, object.eventId, 'date storage object');
    const event = await this.findEvent(object.eventId);
    const scoped = resolveFileEventScope(input.actor, event);
    await this.accessPolicy.requireCanReadEvent(scoped.actor, event, 'date storage object', scoped.scope);
    const pmcm = input.actor.role === OpsUserRole.PmcmAdmin;
    if (!pmcm && (!input.actor.id || object.uploaderActorId !== input.actor.id)) {
      await this.accessPolicy.recordForbiddenAccess(input.actor, 'date storage object', object.eventId);
      throw new ForbiddenException('Only the person who sent this file, or PMCM, can set when it expires');
    }
    const saved = await this.prisma.opsStoredObject.update({ where: { id: object.id }, data: { expiresAt: input.expiresAt ? new Date(input.expiresAt) : null } });
    await this.auditStorageAction(input.actor, saved, input.expiresAt ? 'Set when a stored file expires' : 'Cleared a stored file expiry', AuditActionType.Update, 'expiry_set', { expiresAt: input.expiresAt });
    return this.presentForActor(input.actor, this.mapObject(saved));
  }

  /**
   * Removes uploads that never finished: requested or failed and untouched for ABANDONED_UPLOAD_DAYS. They were never
   * stored, so nothing can reference them; any partial bytes at the provider are deleted and the record is marked
   * deleted (a later retry of the same upload can still resume it). Returns how many were removed.
   */
  async cleanUpAbandonedUploads(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - ABANDONED_UPLOAD_DAYS * 24 * 60 * 60 * 1000);
    const abandoned = await this.prisma.opsStoredObject.findMany({
      where: { storedAt: null, updatedAt: { lt: cutoff }, lifecycleState: { in: ['requested', 'failed'] } },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: ABANDONED_UPLOAD_BATCH,
    });
    let removed = 0;
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: one bounded batch per sweep; each upload has its own provider bytes to delete.
    for (const object of abandoned) {
      if (await this.removeAbandonedUpload(object, cutoff)) removed += 1;
    }
    return removed + await this.cleanUpUnattachedConversationFiles(now);
  }

  /**
   * Removes conversation files that were stored but never attached to a message, once they are older than a day.
   * Whether a file is attached is the communication context's answer, through the gate; storage never reads its tables.
   */
  private async cleanUpUnattachedConversationFiles(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - UNATTACHED_CONVERSATION_FILE_HOURS * 60 * 60 * 1000);
    let removed = 0;
    let cursor: { storedAt: Date; id: string } | null = null;
    // Sent files stay stored for good and are the oldest rows, so the sweep pages past them instead of re-reading the
    // same batch every run; otherwise unsent files stop being removed once a batch's worth of sent ones is old.
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: pages of ABANDONED_UPLOAD_BATCH rows, at most UNATTACHED_SWEEP_MAX_PAGES per sweep.
    for (let page = 0; page < UNATTACHED_SWEEP_MAX_PAGES && removed < ABANDONED_UPLOAD_BATCH; page += 1) {
      const candidates: OpsStoredObject[] = await this.prisma.opsStoredObject.findMany({
        where: {
          usage: 'communication_attachment', lifecycleState: 'stored', deletedAt: null, storedAt: { lt: cutoff },
          ...(cursor ? { OR: [{ storedAt: { gt: cursor.storedAt } }, { storedAt: cursor.storedAt, id: { gt: cursor.id } }] } : {}),
        },
        orderBy: [{ storedAt: 'asc' }, { id: 'asc' }],
        take: ABANDONED_UPLOAD_BATCH,
      });
      if (!candidates.length) break;
      if (!this.attachmentGate) throw new ServiceUnavailableException('Conversation access is unavailable');
      const unattached = await this.attachmentGate.unattachedObjectIds(candidates.map((object) => object.id));
      // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: the same bounded page; each file has its own provider bytes to delete.
      for (const object of candidates) {
        if (unattached.has(object.id) && await this.removeUnattachedFile(object, cutoff)) removed += 1;
      }
      if (candidates.length < ABANDONED_UPLOAD_BATCH) break;
      const last = candidates[candidates.length - 1]!;
      cursor = { storedAt: last.storedAt!, id: last.id };
    }
    return removed;
  }

  /**
   * Same provider-delete and lifecycle path as an abandoned upload. A send may attach the file after the gate answered,
   * so it is asked again right before removal; the lifecycle update only applies while the file is still stored and old.
   */
  private async removeUnattachedFile(object: OpsStoredObject, cutoff: Date) {
    const stillUnattached = await this.attachmentGate?.unattachedObjectIds([object.id]);
    if (!stillUnattached?.has(object.id)) return false;
    // The record is marked deleted first, and the bytes go only when that guarded update won.
    const changed = await this.prisma.opsStoredObject.updateMany({
      where: { id: object.id, usage: 'communication_attachment', lifecycleState: 'stored', deletedAt: null, storedAt: { lt: cutoff } },
      data: { lifecycleState: 'deleted', deletedAt: new Date() },
    });
    if (changed.count !== 1) return false;
    if (object.providerObjectKey && this.adapter) {
      await this.adapter.deleteObject({ objectId: object.id, providerObjectKey: object.providerObjectKey }).catch(() => undefined);
    }
    await this.auditStorageAction(ABANDONED_UPLOAD_CLEANUP_ACTOR, { ...object, lifecycleState: 'deleted' }, 'Removed a file that was never sent', AuditActionType.General, 'unattached_removed', { previousState: 'stored' });
    return true;
  }

  private async removeAbandonedUpload(object: OpsStoredObject, cutoff: Date) {
    // Only if it is still unfinished and untouched: an upload that resumed meanwhile is left alone, bytes included,
    // so the record is claimed first and the provider bytes are deleted only after that guarded update won.
    const changed = await this.prisma.opsStoredObject.updateMany({
      where: { id: object.id, storedAt: null, updatedAt: { lt: cutoff }, lifecycleState: { in: ['requested', 'failed'] } },
      data: { lifecycleState: 'deleted', deletedAt: new Date() },
    });
    if (changed.count !== 1) return false;
    if (object.providerObjectKey && this.adapter) {
      await this.adapter.deleteObject({ objectId: object.id, providerObjectKey: object.providerObjectKey }).catch(() => undefined);
    }
    await this.auditStorageAction(ABANDONED_UPLOAD_CLEANUP_ACTOR, { ...object, lifecycleState: 'deleted' }, 'Removed an upload that never finished', AuditActionType.General, 'abandoned_removed', { previousState: object.lifecycleState });
    return true;
  }

  /** The stored bytes of an object, read through the provider the way a download would. */
  private async readProviderBytes(object: OpsStoredObject): Promise<Uint8Array> {
    if (!this.adapter || !object.providerObjectKey) throw new ServiceUnavailableException('Storage provider is not configured');
    const authorization = await this.adapter.issueDownloadAuthorization(this.adapterRequest(object));
    if (authorization.downloadUrl.startsWith('localfs://')) {
      if (!this.adapter.readAuthorizedDownload) throw new ServiceUnavailableException('This storage provider requires a direct HTTP download');
      return this.adapter.readAuthorizedDownload(authorization.downloadUrl, object.providerObjectKey);
    }
    const response = await fetch(authorization.downloadUrl);
    if (!response.ok) throw new ServiceUnavailableException('Storage provider could not read the source file');
    return new Uint8Array(await response.arrayBuffer());
  }

  /** Non-PMCM actors never see a billing statement file before PMCM sends the statement. */
  private async unsentBillingStatementIds(actor: ResolvedEventOpsActor, objects: OpsStoredObject[]): Promise<Set<string>> {
    if (actor.role === OpsUserRole.PmcmAdmin || actor.role === OpsUserRole.System) return new Set();
    const statementIds = objects.filter((object) => object.ownerRecordType === 'billing_statement').map((object) => object.ownerRecordId);
    if (statementIds.length === 0) return new Set();
    const unsent = await this.prisma.opsBillingStatement.findMany({ where: { id: { in: statementIds }, sentAt: null }, select: { id: true } });
    return new Set(unsent.map((statement) => statement.id));
  }

  private async assertBillingStatementSent(actor: ResolvedEventOpsActor, object: OpsStoredObject) {
    if ((await this.unsentBillingStatementIds(actor, [object])).has(object.ownerRecordId)) throw new NotFoundException('Stored object not found');
  }

  /**
   * Per-object read context: the visibility of every requirement the object is bound to,
   * and whether its billing statement has been sent. PMCM is never narrowed. Other roles
   * read bindings only for the object ids in question, so a cap cannot hide a narrowing.
   */
  private async readAccessContexts(actor: ResolvedEventOpsActor, eventId: string, objects: OpsStoredObject[]): Promise<(object: OpsStoredObject) => FileAccessContext> {
    if (actor.role === OpsUserRole.PmcmAdmin || actor.role === OpsUserRole.System) {
      return () => ({ requirementVisibility: [], billingStatementSent: true });
    }
    const visibility: Record<string, string[]> = (await this.platformReferences?.findFileRequirementVisibility(eventId)) ?? {};
    const bindings = (await this.platformReferences?.findStoredObjectRequirementBindings(eventId, objects.map((object) => object.id))) ?? [];
    const unsent = await this.unsentBillingStatementIds(actor, objects);
    const boundTypes = new Map<string, string[]>();
    for (const binding of bindings) boundTypes.set(binding.objectId, [...(boundTypes.get(binding.objectId) ?? []), binding.documentType]);
    return (object) => ({
      requirementVisibility: requirementVisibilityFor(object, boundTypes.get(object.id) ?? [], visibility),
      billingStatementSent: !unsent.has(object.ownerRecordId),
    });
  }


  private assertSupportedOwner(ownerRecordType: string, usage: string) {
    if (!isSupportedStorageOwner(ownerRecordType, usage)) {
      throw new BadRequestException('Storage owner reference is not supported for this usage');
    }
  }

  /**
   * Write paths: the uploader's own object under the object-level rule, not requirement or billing read state. A client
   * may finish uploading proof of payment they started, though only PMCM can read it afterwards.
   */
  private async assertCanAccessObject(actor: ResolvedEventOpsActor, object: OpsStoredObject, resource: string) {
    const ownClientProof = actor.role === OpsUserRole.Client && object.usage === 'payment_receipt_evidence' && object.uploaderActorId === actor.id;
    if (!ownClientProof && !canAccessStoredObject(actor, object, WRITE_ACCESS_CONTEXT)) {
      await this.accessPolicy.recordForbiddenAccess(actor, resource, object.eventId);
      throw new ForbiddenException('Stored object is outside the actor role scope');
    }
  }

  private async assertCanDownload(actor: ResolvedEventOpsActor, object: OpsStoredObject, resource: string) {
    if (object.usage === 'communication_attachment') await this.assertThreadMembership(actor, object.ownerRecordId, object.eventId, resource, { open: false });
    const contextFor = await this.readAccessContexts(actor, object.eventId, [object]);
    if (!canDownloadStoredObject(actor, object, contextFor(object))) {
      await this.accessPolicy.recordForbiddenAccess(actor, resource, object.eventId);
      throw new ForbiddenException('Stored object is outside the actor role scope');
    }
  }

  private async assertUploadOwner(input: StorageServiceRequest) {
    if (input.usage === 'communication_attachment') await this.assertCommunicationUploadOwner(input);
    if (input.usage === 'supplier_document') await this.assertSupplierUploadOwner(input);
    if (input.usage === 'client_document' || input.usage === 'signed_conforme') await this.assertClientUploadOwner(input);
    if (input.usage === 'payment_receipt_evidence') await this.assertReceiptEvidenceOwner(input);
    if (input.ownerRecordType === 'client_review_item') await this.assertStylingMoodboardOwner(input);
  }

  /** FR-09: a moodboard image belongs to one styling option of this event, under its own target. */
  private async assertStylingMoodboardOwner(input: StorageServiceRequest) {
    const target = /^styling-moodboard:([A-Za-z0-9_-]{1,100}):([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(input.logicalTarget);
    if (!target || target[1] !== input.ownerRecordId) throw new ForbiddenException('Moodboard images must target their styling option');
    const item = await this.prisma.opsClientReviewItem.findFirst({ where: { id: input.ownerRecordId, eventId: input.eventId, kind: 'styling' }, select: { id: true } });
    if (!item) throw new ForbiddenException('Moodboard images must belong to a styling option of this event');
  }

  private async assertSupplierUploadOwner(input: StorageServiceRequest) {
    await this.requireSupplierOwnsUpload(input);
    if (await this.isRequirementTarget(input)) return;
    if (await this.isOwnPayoutReceiptTarget(input)) return;
    await this.assertBookingTarget(input);
  }

  private async requireSupplierOwnsUpload(input: StorageServiceRequest) {
    const actor = input.actor;
    if (input.ownerRecordType !== 'supplier') throw new BadRequestException('Supplier documents must belong to a supplier');
    if (actor.role === OpsUserRole.Supplier && (!actor.supplierId || input.ownerRecordId !== actor.supplierId)) {
      await this.accessPolicy.recordForbiddenAccess(actor, 'request supplier document upload', input.eventId);
      throw new ForbiddenException('Supplier documents must belong to the verified supplier');
    }
  }

  /** A file requirement the supplier may answer on an event where they are selected. */
  private async isRequirementTarget(input: StorageServiceRequest): Promise<boolean> {
    const requirement = /^supplier-requirement:([a-z][a-z0-9_]{1,62}):([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(input.logicalTarget);
    if (!requirement) return false;
    const booking = await this.prisma.opsSupplierQuoteRequest.findFirst({
      where: { eventId: input.eventId, supplierId: input.ownerRecordId, status: 'selected' }, select: { id: true },
    });
    const allowed = await this.platformReferences?.supplierMayUploadRequirement(input.eventId, requirement[1], input.ownerRecordId);
    if (!booking || !allowed) throw new ForbiddenException('Supplier document target is outside the verified requirement');
    return true;
  }

  /** A contract or creative upload for a confirmed booking of this supplier. */
  private async assertBookingTarget(input: StorageServiceRequest) {
    const match = /^supplier-(contract|creative):([A-Za-z0-9_-]{1,100}):([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(input.logicalTarget);
    if (!match) throw new ForbiddenException('Supplier document target is outside the verified booking');
    const request = await this.prisma.opsSupplierQuoteRequest.findFirst({
      where: { id: match[2], eventId: input.eventId, supplierId: input.ownerRecordId, status: 'selected', assignmentStatus: 'confirmed' }, select: { id: true },
    });
    if (!request) throw new ForbiddenException('Supplier document target is outside the verified booking');
    await this.assertCreativeTaskOwner(input, match);
  }

  /** A supplier's official receipt targets one payout PMCM released to that supplier on this event. */
  private async isOwnPayoutReceiptTarget(input: StorageServiceRequest): Promise<boolean> {
    const receipt = /^supplier-payout-receipt:([A-Za-z0-9_-]{1,100}):([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(input.logicalTarget);
    if (!receipt) return false;
    const payout = await this.prisma.opsSupplierPayoutRecord.findFirst({
      where: { id: receipt[1], eventId: input.eventId, supplierId: input.ownerRecordId, kind: 'release' }, select: { id: true },
    });
    if (!payout) throw new ForbiddenException("Supplier receipt target is outside the supplier's payments");
    return true;
  }

  private async assertCreativeTaskOwner(input: StorageServiceRequest, match: RegExpExecArray) {
    if (match[1].toLowerCase() !== 'creative') return;
    const task = await this.prisma.opsSupplierCreativeTask.findFirst({
      where: { requestId: match[2], eventId: input.eventId, supplierId: input.ownerRecordId }, select: { id: true },
    });
    if (!task) throw new ForbiddenException('Supplier creative upload is outside the verified task');
  }

  /** A conversation file targets its own conversation, and may be requested only by an active member of an open one. */
  private async assertCommunicationUploadOwner(input: StorageServiceRequest) {
    const threadPattern = input.ownerRecordId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const target = new RegExp(`^communication-attachment:${threadPattern}:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`, 'i');
    if (input.ownerRecordType !== 'communication_thread' || !target.test(input.logicalTarget)) throw new BadRequestException('Conversation files must target their conversation');
    await this.assertThreadMembership(input.actor, input.ownerRecordId, input.eventId, 'request storage upload', { open: true });
  }

  /**
   * Conversation membership, checked through the communication context's gate. A removed member, or a file from
   * another event, fails the same way; a closed conversation refuses new files only when `open` is requested.
   */
  private async assertThreadMembership(actor: ResolvedEventOpsActor, threadId: string, eventId: string, resource: string, options: { open: boolean }) {
    if (!this.attachmentGate) throw new ServiceUnavailableException('Conversation access is unavailable');
    const access = await this.attachmentGate.findThreadAccess({ threadId, actorId: actor.id ?? '' });
    if (!access || access.eventId !== eventId || !access.activeMember) {
      await this.accessPolicy.recordForbiddenAccess(actor, resource, eventId);
      throw new ForbiddenException('Only an active member of this conversation can use its files');
    }
    if (options.open && access.closed) throw new ConflictException('This conversation is closed');
  }

  /** Only the person who attached a file may send its bytes or confirm it, and only while still a member. */
  private async assertConversationUploader(actor: ResolvedEventOpsActor, object: OpsStoredObject, resource: string) {
    if (object.usage !== 'communication_attachment') return;
    await this.assertThreadMembership(actor, object.ownerRecordId, object.eventId, resource, { open: false });
    if (object.uploaderActorId !== actor.id) throw new ForbiddenException('Only the person who attached this file can upload it');
  }

  /** Evidence belongs to one live receipt held for this event, under its own target. */
  private async assertReceiptEvidenceOwner(input: StorageServiceRequest) {
    if (input.ownerRecordType !== 'payment_receipt') throw new BadRequestException('Receipt evidence must belong to a payment receipt');
    const target = /^payment-receipt-evidence:([A-Za-z0-9_-]{1,100}):[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.exec(input.logicalTarget);
    if (!target || target[1] !== input.ownerRecordId) throw new ForbiddenException('Receipt evidence must target its own receipt');
    // A client may add proof only to a payment they reported themselves that PMCM has not checked yet.
    const client = input.actor.role === OpsUserRole.Client;
    const receipt = await this.prisma.opsPaymentReceipt.findFirst({
      where: { id: input.ownerRecordId, eventId: input.eventId, status: { in: client ? ['recorded'] : ['recorded', 'verified'] }, ...(client ? { source: 'client' } : {}) },
      select: { id: true },
    });
    if (!receipt) throw new ForbiddenException('Receipt evidence must belong to a live receipt held for this event');
  }

  private async assertClientUploadOwner(input: StorageServiceRequest) {
    const target = new RegExp(`^client-upload:${input.eventId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$`, 'i');
    if (input.ownerRecordType === 'event' && input.ownerRecordId === input.eventId && target.test(input.logicalTarget)) return;
    if (input.actor.role === OpsUserRole.Client) await this.accessPolicy.recordForbiddenAccess(input.actor, 'request client document upload', input.eventId);
    throw new ForbiddenException('Client documents must target the current event');
  }

  async deleteObject(input: StorageServiceDeletion): Promise<PrismStoredObject> {
    const prisma = this.database(input.context);
    const object = await prisma.opsStoredObject.findUnique({ where: { id: input.objectId } });
    if (!object) throw new NotFoundException('Stored object not found');
    this.assertSupportedOwner(object.ownerRecordType, object.usage);
    await this.accessPolicy.requireActorRole(input.actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System], 'delete storage object', object.eventId);
    if (object.lifecycleState === 'deleted') return this.mapObject(object);
    assertDeletable(object);
    if (!this.adapter) throw new ServiceUnavailableException('Storage provider is not configured');
    await this.adapter.deleteObject({ objectId: object.id, providerObjectKey: object.providerObjectKey ?? '' });
    const updated = await prisma.opsStoredObject.updateMany({
      where: { id: object.id, lifecycleState: 'stored' },
      data: { lifecycleState: 'deleted', deletedAt: new Date() },
    });
    const saved = await prisma.opsStoredObject.findUniqueOrThrow({ where: { id: object.id } });
    if (updated.count !== 1 && saved.lifecycleState !== 'deleted') throw new ConflictException('Storage object state changed; refresh before deleting');
    if (updated.count === 1) {
      await this.auditStorageAction(input.actor, saved, 'Deleted stored file', AuditActionType.General, 'deleted', {}, input.context);
    }
    return this.mapObject(saved);
  }

  private async authorizeEvent(eventId: string, actor: ResolvedEventOpsActor, usage: StorageServiceRequest['usage'], resource: string) {
    await this.requireActorEventScope(actor, eventId, resource);
    const upload = this.isUploadResource(resource);
    if (upload) await this.requireUploadRole(actor, usage, resource, eventId);
    if (!upload && usage === 'supplier_document') await this.requireSupplierDocumentRole(actor, resource, eventId);
    const event = await this.findEvent(eventId);
    if (upload && event.archived) throw new ConflictException('Archived events do not accept file uploads');
    if (this.canSkipEventRead(actor, usage, upload)) return actor;
    const scoped = resolveFileEventScope(actor, event);
    await this.accessPolicy.requireCanReadEvent(scoped.actor, event, resource, scoped.scope);
    return scoped.actor;
  }

  private async requireActorEventScope(actor: ResolvedEventOpsActor, eventId: string, resource: string) {
    if (!actor.eventId || actor.eventId === eventId) return;
    await this.accessPolicy.recordForbiddenAccess(actor, resource, eventId);
    throw new ForbiddenException('Storage object is outside the actor event scope');
  }

  private isUploadResource(resource: string) {
    return resource === 'request storage upload' || resource === 'confirm storage upload';
  }

  private async requireUploadRole(actor: ResolvedEventOpsActor, usage: StorageServiceRequest['usage'], resource: string, eventId: string) {
    const roles: Record<StorageServiceRequest['usage'], OpsUserRoleValue[]> = {
      signed_conforme: [OpsUserRole.PmcmAdmin, OpsUserRole.Client],
      client_document: [OpsUserRole.PmcmAdmin, OpsUserRole.Client],
      supplier_document: [OpsUserRole.PmcmAdmin, OpsUserRole.Supplier],
      guest_feedback_media: [OpsUserRole.PmcmAdmin, OpsUserRole.Guest],
      // Coordinators never read billing or proposal deliverables, so they cannot upload them either.
      event_deliverable: [OpsUserRole.PmcmAdmin, OpsUserRole.System],
      event_game_media: [OpsUserRole.PmcmAdmin, OpsUserRole.Coordinator],
      event_game_branding: [OpsUserRole.PmcmAdmin, OpsUserRole.Coordinator],
      // Proof of payment is finance's to read. A client may upload it only for a payment they reported (checked above).
      payment_receipt_evidence: [OpsUserRole.PmcmAdmin, OpsUserRole.System, OpsUserRole.Client],
      // Anyone in a conversation may attach to it; membership of that conversation is the real gate.
      communication_attachment: [OpsUserRole.PmcmAdmin, OpsUserRole.System, OpsUserRole.Client, OpsUserRole.Supplier, OpsUserRole.Coordinator],
      quote_request_attachment: [OpsUserRole.PmcmAdmin],
    };
    await this.accessPolicy.requireActorRole(actor, roles[usage], resource, eventId);
  }

  private requireSupplierDocumentRole(actor: ResolvedEventOpsActor, resource: string, eventId: string) {
    return this.accessPolicy.requireActorRole(actor, [OpsUserRole.PmcmAdmin, OpsUserRole.System, OpsUserRole.Supplier], resource, eventId);
  }

  private canSkipEventRead(actor: ResolvedEventOpsActor, usage: StorageServiceRequest['usage'], upload: boolean) {
    return (upload && (actor.role === OpsUserRole.PmcmAdmin || actor.role === OpsUserRole.System || (actor.role === OpsUserRole.Guest && usage === 'guest_feedback_media')));
  }

  private async findEvent(eventId: string) {
    if (!this.platformReferences) throw new ServiceUnavailableException('Event access read model is unavailable');
    const event = await this.platformReferences.findStorageEventScope(eventId);
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  private async persistFailedRequest(input: StorageServiceRequest, declaration: ReturnType<StorageValidationService['validateDeclaration']>, objectId: string, providerObjectKey: string, reason: string, context?: PrismTransactionContext) {
    const prisma = this.database(context);
    const existing = await this.findExisting(input, context);
    if (existing) {
      this.assertSameLogicalContent(existing, input, declaration);
      if (existing.lifecycleState === 'stored') return existing;
      return prisma.opsStoredObject.update({ where: { id: existing.id }, data: { lifecycleState: 'failed', failureReason: reason, failedAt: new Date() } });
    }
    return prisma.opsStoredObject.create({
      data: {
        id: objectId,
        eventId: input.eventId,
        ownerRecordType: input.ownerRecordType,
        ownerRecordId: input.ownerRecordId,
        usage: input.usage,
        logicalTarget: input.logicalTarget,
        originalFileName: declaration.fileName,
        contentType: declaration.contentType,
        declaredByteSize: declaration.byteSize,
        checksumSha256: declaration.checksumSha256,
        uploaderActorId: input.actor.id ?? 'unknown',
        uploaderActorRole: input.actor.role,
        lifecycleState: 'failed',
        providerObjectKey,
        failureReason: reason,
        idempotencyKey: input.idempotencyKey ?? null,
        failedAt: new Date(),
      },
    });
  }

  private async markFailed(id: string, reason: string, context?: PrismTransactionContext) {
    await this.database(context).opsStoredObject.updateMany({ where: { id, lifecycleState: 'requested' }, data: { lifecycleState: 'failed', failureReason: reason, failedAt: new Date() } });
  }

  private confirmAlreadyStored(object: OpsStoredObject, input: StorageServiceConfirmation) {
    this.assertConfirmationDeclaration(object, input, 'Stored object is already bound to different content');
    return this.mapObject(object);
  }

  private assertConfirmationDeclaration(object: OpsStoredObject, input: StorageServiceConfirmation, message = 'Confirmation does not match the upload declaration') {
    if (object.checksumSha256 !== input.checksumSha256.toLowerCase() || object.declaredByteSize !== input.byteSize) throw new ConflictException(message);
  }

  private async confirmWithAdapter(object: OpsStoredObject, input: StorageServiceConfirmation) {
    if (!this.adapter) {
      await this.markFailed(object.id, 'Storage provider is not configured', input.context);
      throw new ServiceUnavailableException('Storage provider is not configured');
    }
    const usage = object.usage as StorageServiceRequest['usage'];
    const declaration = this.validation.validateDeclaration({ fileName: object.originalFileName, contentType: object.contentType, byteSize: object.declaredByteSize, usage, checksumSha256: object.checksumSha256 });
    if (input.bytes) {
      try {
        this.validation.validateBytes({ ...declaration, usage }, input.bytes);
      } catch (error) {
        await this.markFailed(object.id, error instanceof Error ? error.message : 'Uploaded bytes failed validation', input.context);
        throw error;
      }
    }
    const confirmation = await this.adapter.confirmUpload({ objectId: object.id, eventId: object.eventId, usage, contentType: object.contentType, byteSize: object.declaredByteSize, checksumSha256: object.checksumSha256, providerObjectKey: object.providerObjectKey ?? '', bytes: input.bytes });
    if (confirmation.observedBytes) {
      try {
        this.validation.validateBytes({ ...declaration, usage }, confirmation.observedBytes);
      } catch (error) {
        await this.markFailed(object.id, error instanceof Error ? error.message : 'Provider bytes failed validation', input.context);
        throw error;
      }
    }
    if (confirmation.byteSize !== object.declaredByteSize || confirmation.checksumSha256.toLowerCase() !== object.checksumSha256) {
      await this.markFailed(object.id, 'Storage provider returned bytes that do not match the declaration', input.context);
      throw new ConflictException('Storage provider returned bytes that do not match the declaration');
    }
    return confirmation;
  }

  private async persistStored(object: OpsStoredObject, confirmation: { providerName: string; providerObjectKey: string }, actor: ResolvedEventOpsActor, context?: PrismTransactionContext) {
    return this.withWritableEventLock(object.eventId, async (prisma) => {
      const updated = await prisma.opsStoredObject.updateMany({ where: { id: object.id, lifecycleState: 'requested', providerObjectKey: object.providerObjectKey }, data: { lifecycleState: 'stored', providerName: confirmation.providerName, providerObjectKey: confirmation.providerObjectKey, storedAt: new Date(), failureReason: null } });
      const saved = await prisma.opsStoredObject.findUniqueOrThrow({ where: { id: object.id } });
      if (updated.count !== 1 && saved.lifecycleState !== 'stored') throw new ConflictException('Storage object state changed; refresh before confirming');
      if (updated.count === 1) {
        await this.auditStorageAction(actor, saved, 'Confirmed file upload', AuditActionType.Upload, 'upload_confirmed', {}, { prisma, correlationId: `storage-upload:${saved.id}` });
      }
      return this.mapObject(saved);
    }, context);
  }

  /**
   * Storage audit rows carry object metadata only: never file bytes, provider
   * object keys, or signed upload/download URLs.
   */
  private async auditStorageAction(
    actor: ResolvedEventOpsActor,
    object: OpsStoredObject,
    action: string,
    actionType: string,
    storageAction: string,
    metadata: Record<string, unknown>,
    context?: PrismTransactionContext,
  ) {
    if (!this.auditWriter) return;
    await writeAudit(this.auditWriter, object.eventId, actor.name, action, {
      actorRole: actor.role, actorEmail: actor.email, actionType, category: AuditCategory.Documents,
      affectedType: 'stored_object', affectedId: object.id, affectedLabel: object.originalFileName,
      metadata: {
        storageAction, usage: object.usage, ownerRecordType: object.ownerRecordType, ownerRecordId: object.ownerRecordId,
        contentType: object.contentType, byteSize: object.declaredByteSize, ...metadata,
      },
    }, context);
  }

  private async withWritableEventLock<T>(eventId: string, operation: (prisma: Prisma.TransactionClient) => Promise<T>, context?: PrismTransactionContext): Promise<T> {
    const run = async (prisma: Prisma.TransactionClient) => {
      if (!this.platformReferences) throw new ServiceUnavailableException('Event access read model is unavailable');
      const event = await this.platformReferences.findStorageEventScope(eventId, { prisma, correlationId: `storage-event:${eventId}` });
      if (!event) throw new NotFoundException('Event not found');
      if (event.archived) throw new ConflictException('Archived events do not accept file uploads');
      return operation(prisma);
    };
    if (context) return run(context.prisma);
    return this.prisma.$transaction((tx) => run(tx));
  }

  private findExisting(input: Pick<StorageServiceRequest, 'eventId' | 'usage' | 'logicalTarget' | 'idempotencyKey'>, context?: PrismTransactionContext) {
    if (input.idempotencyKey) return this.database(context).opsStoredObject.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    return this.database(context).opsStoredObject.findUnique({ where: { eventId_usage_logicalTarget: { eventId: input.eventId, usage: input.usage, logicalTarget: input.logicalTarget } } });
  }

  private database(context?: PrismTransactionContext) {
    return context?.prisma ?? this.prisma;
  }

  private assertSameLogicalContent(object: OpsStoredObject, input: StorageServiceRequest, declaration: ReturnType<StorageValidationService['validateDeclaration']>) {
    this.assertSupportedOwner(object.ownerRecordType, object.usage);
    if (!sameUploadOwnerAndActor(object, input) || !sameUploadContent(object, input, declaration)) {
      throw new ConflictException('Storage logical target is already bound to different content');
    }
  }

  private adapterRequest(object: OpsStoredObject): StorageAdapterRequest {
    return {
      objectId: object.id,
      eventId: object.eventId,
      usage: object.usage as StorageServiceRequest['usage'],
      contentType: object.contentType,
      byteSize: object.declaredByteSize,
      checksumSha256: object.checksumSha256,
      providerObjectKey: object.providerObjectKey ?? '',
    };
  }

  private providerObjectKey(eventId: string, usage: string, objectId: string, fileName: string) {
    const extension = fileName.split('.').pop()?.toLowerCase() ?? 'bin';
    return `events/${eventId}/objects/${usage}/${objectId}.${extension}`;
  }

  private mapObject(object: OpsStoredObject): PrismStoredObject {
    return {
      id: object.id,
      eventId: object.eventId,
      ownerRecordType: object.ownerRecordType,
      ownerRecordId: object.ownerRecordId,
      logicalTarget: object.logicalTarget,
      usage: object.usage as PrismStoredObject['usage'],
      originalFileName: object.originalFileName,
      contentType: object.contentType,
      declaredByteSize: object.declaredByteSize,
      checksumSha256: object.checksumSha256,
      uploaderActorId: object.uploaderActorId,
      uploaderActorRole: object.uploaderActorRole,
      lifecycleState: object.lifecycleState as PrismStoredObject['lifecycleState'],
      providerName: object.providerName,
      providerObjectKey: object.providerObjectKey,
      failureReason: object.failureReason,
      requestedAt: object.requestedAt.toISOString(),
      storedAt: object.storedAt?.toISOString() ?? null,
      failedAt: object.failedAt?.toISOString() ?? null,
      deletedAt: object.deletedAt?.toISOString() ?? null,
      expiresAt: object.expiresAt?.toISOString() ?? null,
      createdAt: object.createdAt.toISOString(),
      updatedAt: object.updatedAt.toISOString(),
    };
  }
}
