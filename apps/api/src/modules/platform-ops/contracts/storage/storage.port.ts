import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';
import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import type {
  ConfirmStorageUploadInput,
  PrismEventGameLobbyLogoUploadTicket,
  PrismEventGameMediaAuthorization,
  PrismEventGameMediaUploadTicket,
  PrismStoredObject,
  RequestStorageUploadInput,
  StorageUsage,
} from '@prism/types';

export const STORAGE_ADAPTER = Symbol('STORAGE_ADAPTER');
export const STORED_SUPPLIER_UPLOAD_READER = Symbol('STORED_SUPPLIER_UPLOAD_READER');
export const STORED_REQUIREMENT_UPLOAD_READER = Symbol('STORED_REQUIREMENT_UPLOAD_READER');
export const STORED_RECEIPT_EVIDENCE_READER = Symbol('STORED_RECEIPT_EVIDENCE_READER');
export const GUEST_FEEDBACK_MEDIA_STORE = Symbol('GUEST_FEEDBACK_MEDIA_STORE');
export const STORED_COMMUNICATION_ATTACHMENT_READER = Symbol('STORED_COMMUNICATION_ATTACHMENT_READER');
export const COMMUNICATION_ATTACHMENT_GATE = Symbol('COMMUNICATION_ATTACHMENT_GATE');
export const QUOTE_REQUEST_FILE_STORE = Symbol('QUOTE_REQUEST_FILE_STORE');
export const PROPOSAL_PDF_STORE = Symbol('PROPOSAL_PDF_STORE');
export const BILLING_STATEMENT_PDF_STORE = Symbol('BILLING_STATEMENT_PDF_STORE');
export const EVENT_COVER_STORE = Symbol('EVENT_COVER_STORE');
export const EVENT_GAME_MEDIA_STORE = Symbol('EVENT_GAME_MEDIA_STORE');

export type GuestFeedbackMediaReference = {
  id: string;
  originalFileName: string;
  contentType: string;
  byteSize: number;
};

export interface GuestFeedbackMediaStore {
  storeGuestFeedbackMedia(input: { eventId: string; fileName: string; contentType: string; bytes: Uint8Array }): Promise<GuestFeedbackMediaReference>;
  findStoredGuestFeedbackMedia(input: { eventId: string; objectId: string }): Promise<GuestFeedbackMediaReference | null>;
}

export type StoredSupplierUploadReference = {
  id: string;
  originalFileName: string;
  contentType: string;
  declaredByteSize: number;
  checksumSha256: string;
};

export type StoredSupplierUploadLookup = {
  objectId: string;
  eventId: string;
  supplierId: string;
  logicalTargetPrefix: string;
  checksumSha256?: string;
};

export interface StoredSupplierUploadReader {
  findConfirmedSupplierUpload(input: StoredSupplierUploadLookup): Promise<StoredSupplierUploadReference | null>;
}

export type StoredRequirementUploadReference = {
  id: string;
  eventId: string;
  logicalTarget: string;
  ownerRecordType: string;
  ownerRecordId: string;
  usage: StorageUsage;
  lifecycleState: StorageLifecycleState;
  originalFileName: string;
  contentType: string;
  declaredByteSize: number;
  uploaderActorId: string;
  uploaderActorRole: string;
};

export interface StoredRequirementUploadReader {
  findStoredRequirementUpload(input: { eventId: string; objectId: string; context?: PrismTransactionContext }): Promise<StoredRequirementUploadReference | null>;
  findStoredFileExpiries(input: { eventId: string; objectIds: string[] }): Promise<Map<string, Date>>;
}

export type StoredReceiptEvidence = { objectId: string; fileName: string; contentType: string; byteSize: number };

export interface StoredReceiptEvidenceReader {
  findConfirmedReceiptEvidence(input: { eventId: string; receiptId: string; objectId: string }): Promise<StoredReceiptEvidence | null>;
  describeReceiptEvidence(objectIds: string[]): Promise<Map<string, StoredReceiptEvidence>>;
}

export type StoredCommunicationAttachmentRecord = {
  id: string;
  eventId: string;
  ownerRecordType: string;
  ownerRecordId: string;
  usage: string;
  lifecycleState: string;
  uploaderActorId: string;
  fileName: string;
  contentType: string;
  byteSize: number;
};

export type StoredCommunicationAttachment = { id: string; fileName: string; contentType: string; byteSize: number };

export interface StoredCommunicationAttachmentReader {
  findStoredCommunicationAttachments(input: { objectIds: string[]; context?: PrismTransactionContext }): Promise<Map<string, StoredCommunicationAttachmentRecord>>;
  describeCommunicationAttachments(objectIds: string[]): Promise<Map<string, StoredCommunicationAttachment>>;
}

export type QuoteRequestFile = { id: string; fileName: string; contentType: string; byteSize: number };

export interface QuoteRequestFileStore {
  describeEventLibraryFiles(eventId: string, objectIds: string[]): Promise<Map<string, QuoteRequestFile>>;
  readEventLibraryFile(eventId: string, objectId: string): Promise<{ file: QuoteRequestFile; bytes: Uint8Array } | null>;
}

export type ProposalPdfUpload = {
  eventId: string;
  versionId: string;
  fileName: string;
  pdf: Uint8Array;
  actor: ResolvedEventOpsActor;
  context: PrismTransactionContext;
};

export interface ProposalPdfStore {
  storeProposalPdf(input: ProposalPdfUpload): Promise<{ providerObjectKey: string }>;
  findStoredProposalPdf(input: { eventId: string; versionId: string }): Promise<string | null>;
}

export type BillingStatementPdfUpload = {
  eventId: string;
  statementId: string;
  sourceId: string;
  fileName: string;
  pdf: Uint8Array;
  actor: ResolvedEventOpsActor;
};

export type StoredBillingStatementPdf = {
  objectId: string;
  lifecycleState: StorageLifecycleState;
  providerObjectKey: string;
};

export interface BillingStatementPdfStore {
  storeBillingStatementPdf(input: BillingStatementPdfUpload): Promise<StoredBillingStatementPdf>;
}

export type CommunicationThreadAccess = { eventId: string; closed: boolean; activeMember: boolean };

export interface CommunicationAttachmentGate {
  findThreadAccess(input: { threadId: string; actorId: string }): Promise<CommunicationThreadAccess | null>;
  unattachedObjectIds(objectIds: string[]): Promise<Set<string>>;
}

export type StorageLifecycleState = PrismStoredObject['lifecycleState'];

export type StorageUploadLocation = {
  providerName: string;
  providerObjectKey: string;
  uploadUrl: string;
  expiresAt: Date;
};

export type StorageConfirmation = {
  providerName: string;
  providerObjectKey: string;
  byteSize: number;
  checksumSha256: string;
  observedBytes?: Uint8Array;
};

export type StorageDownloadAuthorization = {
  providerName: string;
  providerObjectKey: string;
  downloadUrl: string;
  expiresAt: Date;
};

export type StorageObjectDownloadResult = StorageDownloadAuthorization & {
  fileName: string;
  contentType: string;
  byteSize: number;
};

export type StorageAdapterRequest = {
  objectId: string;
  eventId: string;
  usage: StorageUsage;
  contentType: string;
  byteSize: number;
  checksumSha256: string;
  providerObjectKey: string;
};

export type StorageAdapterConfirmRequest = StorageAdapterRequest & {
  bytes?: Uint8Array;
};

export interface StorageAdapter {
  requestUploadLocation(input: StorageAdapterRequest): Promise<StorageUploadLocation>;
  confirmUpload(input: StorageAdapterConfirmRequest): Promise<StorageConfirmation>;
  issueDownloadAuthorization(input: StorageAdapterRequest): Promise<StorageDownloadAuthorization>;
  deleteObject(input: Pick<StorageAdapterRequest, 'objectId' | 'providerObjectKey'>): Promise<void>;
  writeAuthorizedUpload?(uploadUrl: string, expectedObjectKey: string, contentType: string, bytes: Uint8Array): Promise<void>;
  readAuthorizedDownload?(downloadUrl: string, expectedObjectKey: string): Promise<Uint8Array>;
}

export type StorageRequestResult =
  | { status: 'ready'; object: PrismStoredObject; location: StorageUploadLocation }
  | { status: 'stored'; object: PrismStoredObject }
  | { status: 'failed'; object: PrismStoredObject; reason: string };

export type StorageServiceRequest = RequestStorageUploadInput & {
  actor: ResolvedEventOpsActor;
  context?: PrismTransactionContext;
};

export type StorageServiceConfirmation = ConfirmStorageUploadInput & {
  objectId: string;
  actor: ResolvedEventOpsActor;
  bytes?: Uint8Array;
  context?: PrismTransactionContext;
};

export type StorageServiceDownload = {
  objectId: string;
  actor: ResolvedEventOpsActor;
};

export type StorageServiceByteUpload = StorageServiceDownload & {
  uploadUrl: string;
  bytes: Uint8Array;
};

export type StorageServiceByteDownload = StorageServiceDownload & {
  downloadUrl: string;
};

export type StorageServiceDeletion = StorageServiceDownload & { context?: PrismTransactionContext };

export interface EventCoverStore {
  validateEventCoverReference(input: { eventId: string; objectId: string }, context?: PrismTransactionContext): Promise<void>;
  issueEventCoverDownloadAuthorization(eventId: string, actor: ResolvedEventOpsActor): Promise<PrismEventGameMediaAuthorization>;
  readEventCoverContent(eventId: string, downloadUrl: string, actor: ResolvedEventOpsActor): Promise<{ bytes: Uint8Array; contentType: string }>;
}

export type EventGameMediaUpload = {
  eventId: string;
  gameId: string;
  fileName: string;
  contentType: string;
  declaredByteSize: number;
  checksumSha256: string;
  idempotencyKey: string;
  actor: ResolvedEventOpsActor;
  context?: PrismTransactionContext;
};

export interface EventGameMediaStore {
  requestEventGameLobbyLogoUpload(input: StorageServiceRequest): Promise<PrismEventGameLobbyLogoUploadTicket>;
  requestEventGameMediaUpload(input: EventGameMediaUpload): Promise<PrismEventGameMediaUploadTicket>;
  confirmEventGameLobbyLogoUpload(input: StorageServiceConfirmation & { eventId: string }): Promise<PrismStoredObject>;
  confirmEventGameMediaUpload(input: StorageServiceConfirmation & { eventId: string; gameId: string }): Promise<PrismStoredObject>;
  validateEventGameMediaReferences(input: { eventId: string; gameId: string; objectIds: string[] }, context?: PrismTransactionContext): Promise<void>;
  issueEventGameMediaDownloadAuthorization(input: { eventId: string; gameId: string; objectId: string }, context?: PrismTransactionContext): Promise<PrismEventGameMediaAuthorization>;
  validateEventGameLobbyLogoReference(input: { eventId: string; objectId: string }, context?: PrismTransactionContext): Promise<void>;
  issueEventGameLobbyLogoDownloadAuthorization(input: { eventId: string; objectId: string }, context?: PrismTransactionContext): Promise<PrismEventGameMediaAuthorization>;
}
