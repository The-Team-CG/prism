import { OpsUserRole } from '@prism/kernel/event-core';


export type FileAccessObject = {
  usage: string;
  ownerRecordType: string;
  ownerRecordId: string;
  lifecycleState: string;
  deletedAt: Date | null;
};

export type FileAccessKind = 'signed_conforme' | 'client_document' | 'pmcm_shared_file' | 'billing_statement' | 'proposal_deliverable' | 'styling_moodboard' | 'supplier_document' | 'guest_feedback_media' | 'payment_receipt_evidence' | 'communication_attachment' | 'quote_request_attachment';

export type FileAccessActor = { role: string; supplierId?: string | null };

export type FileAccessContext = {
  requirementVisibility: ReadonlyArray<readonly string[]>;
  billingStatementSent: boolean;
};

const DERIVED_REQUIREMENT_KEY_BY_OWNER_USAGE: Readonly<Record<string, string>> = {
  'event:signed_conforme': 'signed_conforme',
  'billing_statement:event_deliverable': 'billing_statement',
};

const PRIVILEGED_ROLES: readonly string[] = [OpsUserRole.PmcmAdmin, OpsUserRole.System];
const LISTABLE_LIFECYCLES: readonly string[] = ['requested', 'stored', 'failed'];
const PROPOSAL_DOCUMENT_TYPES: readonly string[] = ['proposal', 'ce_proposal', 'briefing_proposal'];

const KIND_BY_OWNER_USAGE: ReadonlyMap<string, FileAccessKind> = new Map<string, FileAccessKind>([
  ['event:signed_conforme', 'signed_conforme'],
  ['event:client_document', 'client_document'],
  ['event:event_deliverable', 'pmcm_shared_file'],
  ['billing_statement:event_deliverable', 'billing_statement'],
  ['proposal_version:event_deliverable', 'proposal_deliverable'],
  ['client_review_item:event_deliverable', 'styling_moodboard'],
  ['supplier:supplier_document', 'supplier_document'],
  ['event:guest_feedback_media', 'guest_feedback_media'],
  ['payment_receipt:payment_receipt_evidence', 'payment_receipt_evidence'],
  ['communication_thread:communication_attachment', 'communication_attachment'],
  ['event:quote_request_attachment', 'quote_request_attachment'],
]);

export function fileAccessKindOf(object: Pick<FileAccessObject, 'usage' | 'ownerRecordType'>): FileAccessKind | null {
  return KIND_BY_OWNER_USAGE.get(`${object.ownerRecordType}:${object.usage}`) ?? null;
}

const KIND_ACCESS: Record<FileAccessKind, (actor: FileAccessActor, object: FileAccessObject, context: FileAccessContext) => boolean> = {
  signed_conforme: (actor) => actor.role === OpsUserRole.Client,
  client_document: (actor) => actor.role === OpsUserRole.Client || actor.role === OpsUserRole.Coordinator,
  pmcm_shared_file: (actor) => actor.role === OpsUserRole.Client,
  billing_statement: (actor, _object, context) => actor.role === OpsUserRole.Client && context.billingStatementSent,
  proposal_deliverable: (actor) => actor.role === OpsUserRole.Client,
  styling_moodboard: (actor) => actor.role === OpsUserRole.Client,
  supplier_document: (actor, object) => actor.role === OpsUserRole.Supplier && Boolean(actor.supplierId) && object.ownerRecordId === actor.supplierId,
  guest_feedback_media: () => false,
  payment_receipt_evidence: () => false,
  communication_attachment: () => true,
  quote_request_attachment: () => false,
};

export function requirementVisibilityFor(
  object: Pick<FileAccessObject, 'usage' | 'ownerRecordType'>,
  boundDocumentTypes: readonly string[],
  visibility: Readonly<Record<string, readonly string[]>>,
): Array<readonly string[]> {
  const keys = new Set(boundDocumentTypes);
  const derived = DERIVED_REQUIREMENT_KEY_BY_OWNER_USAGE[`${object.ownerRecordType}:${object.usage}`];
  if (derived) keys.add(derived);
  return [...keys].flatMap((key) => (visibility[key] ? [visibility[key]] : []));
}

export function canAccessStoredObject(actor: FileAccessActor, object: FileAccessObject, context: FileAccessContext): boolean {
  const kind = fileAccessKindOf(object);
  if (!kind) return false;
  if (PRIVILEGED_ROLES.includes(actor.role)) return true;
  if (!context.requirementVisibility.every((roles) => roles.includes(actor.role))) return false;
  return KIND_ACCESS[kind](actor, object, context);
}

export function canListStoredObject(actor: FileAccessActor, object: FileAccessObject, context: FileAccessContext): boolean {
  if (object.deletedAt) return false;
  if (fileAccessKindOf(object) === 'communication_attachment') return false;
  if (PRIVILEGED_ROLES.includes(actor.role)) {
    return LISTABLE_LIFECYCLES.includes(object.lifecycleState) && canAccessStoredObject(actor, object, context);
  }
  return object.lifecycleState === 'stored' && canAccessStoredObject(actor, object, context);
}

export function canDownloadStoredObject(actor: FileAccessActor, object: FileAccessObject, context: FileAccessContext): boolean {
  return canAccessStoredObject(actor, object, context);
}

export type DocumentRowFacts = { type: string; storageKey: string | null };

export function canReadDocumentRow(
  actor: FileAccessActor,
  row: DocumentRowFacts,
  bound: { object: FileAccessObject | null } & FileAccessContext,
): boolean {
  if (PRIVILEGED_ROLES.includes(actor.role)) return true;
  if (row.type === 'supplier_contract') return false;
  if (row.type === 'billing_statement') return actor.role === OpsUserRole.Client && bound.billingStatementSent;
  if (PROPOSAL_DOCUMENT_TYPES.includes(row.type)) return actor.role === OpsUserRole.Client;
  if (row.storageKey) return bound.object !== null && canListStoredObject(actor, bound.object, bound);
  return actor.role === OpsUserRole.Client && row.type === 'signed_conforme';
}
