import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  OpsBillingStatement,
  OpsDocument,
  OpsEvent,
  OpsPaymentMilestone,
  OpsPostEventDocument,
  OpsSupplierReview,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '@prism/kernel/database';
import { canListStoredObject, canReadDocumentRow, requirementVisibilityFor, type FileAccessActor, type FileAccessObject } from '@prism/kernel/access-control';
import { readUnresolvedCloseoutIssues } from '@prism/contexts/read-models/closeout';
import { readEventAccessScope } from '@prism/contexts/read-models/event-scope';
import { readStoredConformeEvidence } from '@prism/contexts/read-models/file-evidence';
import type { PrismFileRequirementItem, PrismFileRequirementStatus, PrismFileRequirementsMatrix } from '@prism/types';
import {
  mergeFileRequirementOverrides,
  type DerivedFileRequirementItem,
  type FileRequirementSupplier,
} from '../../domain/file-requirement-matrix.policy';

export type FileRequirementStatus = PrismFileRequirementStatus;
export type FileRequirementMatrixItem = PrismFileRequirementItem;
export type FileRequirementsMatrix = PrismFileRequirementsMatrix;

const MAX_SELECTED_SUPPLIERS = 200;

function count(value: number, noun: string) {
  return `${value} ${noun}${value === 1 ? '' : 's'}`;
}

function trackedDeliverablesStatus(documents: OpsPostEventDocument[]): FileRequirementStatus {
  return documents.length > 0 && documents.every(document => document.status === 'submitted') ? 'complete' : 'missing';
}

function distinctSuppliers(rows: Array<{ supplierId: string | null; supplierName: string }>): FileRequirementSupplier[] {
  const byId = new Map<string, FileRequirementSupplier>();
  for (const row of rows) {
    if (row.supplierId && !byId.has(row.supplierId)) byId.set(row.supplierId, { supplierId: row.supplierId, supplierName: row.supplierName });
  }
  return [...byId.values()];
}

function firstStatementSent(statements: ReadonlyArray<{ id: string }>, sentIds: ReadonlySet<string>) {
  const first = statements[0];
  return Boolean(first && sentIds.has(first.id));
}

function audienceView<T extends { type: string; storageKey?: string | null }>(
  audience: FileAccessActor | undefined,
  input: {
    documents: ReadonlyArray<{ type: string; storageKey: string | null }>;
    documentFacts: T[];
    storedObjectById: ReadonlyMap<string, FileAccessObject & { id: string }>;
    storedConforme: (FileAccessObject & { id: string }) | null;
    persistedRequirements: ReadonlyArray<{ key: string; visibleToRoles: string[] }>;
    billingStatements: ReadonlyArray<{ id: string; sentAt: Date | null }>;
  },
) {
  if (!audience) return { visibleDocuments: input.documentFacts, visibleStoredConforme: input.storedConforme, billingReferenceable: true };
  const sentStatementIds = new Set(input.billingStatements.filter((statement) => statement.sentAt !== null).map((statement) => statement.id));
  const boundTypes = new Map<string, string[]>();
  for (const document of input.documents) {
    if (document.storageKey) boundTypes.set(document.storageKey, [...(boundTypes.get(document.storageKey) ?? []), document.type]);
  }
  const visibility: Record<string, string[]> = Object.fromEntries(input.persistedRequirements.map((row) => [row.key, row.visibleToRoles]));
  const accessContext = (object: FileAccessObject & { id: string }) => ({
    requirementVisibility: requirementVisibilityFor(object, boundTypes.get(object.id) ?? [], visibility),
    billingStatementSent: sentStatementIds.has(object.ownerRecordId),
  });
  const visibleDocuments = input.documentFacts.filter((document) => {
    const object = document.storageKey ? input.storedObjectById.get(document.storageKey) ?? null : null;
    return canReadDocumentRow(audience, { type: document.type, storageKey: document.storageKey ?? null },
      object ? { object, ...accessContext(object) } : { object: null, requirementVisibility: [], billingStatementSent: false });
  });
  const storedConforme = input.storedConforme;
  const visibleStoredConforme = storedConforme && !canListStoredObject(audience, storedConforme, accessContext(storedConforme)) ? null : storedConforme;
  const billingReferenceable = canReadDocumentRow(audience, { type: 'billing_statement', storageKey: null },
    { object: null, requirementVisibility: [], billingStatementSent: firstStatementSent(input.billingStatements, sentStatementIds) });
  return { visibleDocuments, visibleStoredConforme, billingReferenceable };
}

@Injectable()
export class FileRequirementsMatrixService {
  constructor(private readonly prisma: PrismaService) {}

  async requireEvent(eventId: string) {
    const event = await readEventAccessScope(this.prisma, eventId);
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async hasSentBillingStatement(eventId: string): Promise<boolean> {
    return (await this.prisma.opsBillingStatement.count({ where: { eventId, sentAt: { not: null } } })) > 0;
  }

  async buildForEvent(eventId: string, prisma: Prisma.TransactionClient = this.prisma, now: Date = new Date(), audience?: FileAccessActor): Promise<FileRequirementsMatrix> {
    const event = await prisma.opsEvent.findUnique({ where: { id: eventId } });
    if (!event) throw new NotFoundException('Event not found');
    const [documents, postEventDocuments, billingStatements, milestones, supplierReviews, issues, clientCloseoutResponse, storedConforme, digitalConforme, logisticsCompletion, persistedRequirements, selectedSupplierRows] = await Promise.all([
      prisma.opsDocument.findMany({ where: { eventId } }),
      prisma.opsPostEventDocument.findMany({ where: { eventId } }),
      prisma.opsBillingStatement.findMany({ where: { eventId } }),
      prisma.opsPaymentMilestone.findMany({ where: { eventId, supersededAt: null } }),
      prisma.opsSupplierReview.findMany({ where: { eventId } }),
      readUnresolvedCloseoutIssues(prisma, eventId),
      prisma.opsClientCloseoutResponse.findUnique({ where: { eventId }, select: { id: true, rating: true, submittedAt: true } }),
      readStoredConformeEvidence(prisma, eventId),
      prisma.opsConformeExecution.findFirst({ where: { eventId, status: 'completed' }, orderBy: { templateVersion: 'desc' }, select: { id: true } }),
      prisma.opsLogisticsCompletion.findUnique({ where: { eventId }, select: { assetReturnsVerified: true, recordedAt: true } }),
      prisma.opsFileRequirement.findMany({ where: { eventId }, orderBy: { key: 'asc' }, take: 200 }),
      prisma.opsSupplierQuoteRequest.findMany({ where: { eventId, status: 'selected' }, select: { supplierId: true, supplierName: true }, orderBy: { id: 'asc' }, take: MAX_SELECTED_SUPPLIERS }),
    ]);
    const storedObjectIds = [...new Set(documents.map((document) => document.storageKey).filter((key): key is string => Boolean(key)))];
    const storedObjects = storedObjectIds.length
      ? await prisma.opsStoredObject.findMany({ where: { id: { in: storedObjectIds } }, select: { id: true, usage: true, lifecycleState: true, ownerRecordType: true, ownerRecordId: true, deletedAt: true, expiresAt: true } })
      : [];
    const storedObjectById = new Map(storedObjects.map((object) => [object.id, object]));
    const objectAvailability = new Map(storedObjects.map((object) => [object.id, object.lifecycleState === 'stored']));
    const objectOwnerSupplier = new Map(storedObjects.map((object) => [object.id, object.ownerRecordType === 'supplier' ? object.ownerRecordId : null]));
    const documentFacts = documents.map((document) => ({
      ...document,
      available: !document.storageKey || objectAvailability.get(document.storageKey) !== false,
      ownerSupplierId: document.storageKey ? objectOwnerSupplier.get(document.storageKey) ?? null : null,
      expiresAt: document.storageKey ? storedObjectById.get(document.storageKey)?.expiresAt ?? null : null,
    }));
    const suppliers = distinctSuppliers(selectedSupplierRows);

    const { visibleDocuments, visibleStoredConforme, billingReferenceable } = audienceView(audience, {
      documents, documentFacts, storedObjectById, storedConforme, persistedRequirements, billingStatements,
    });

    const derived: DerivedFileRequirementItem[] = [
      ...this.itemsForEvent(event, visibleDocuments, postEventDocuments, billingStatements, milestones, supplierReviews, clientCloseoutResponse, visibleStoredConforme, digitalConforme, billingReferenceable),
      this.logisticsItem(logisticsCompletion),
      {
        key: 'issues', label: 'Urgent issues', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin'],
        sourceWorkflow: 'live_ops', status: issues.length === 0 ? 'complete' : 'pending', auditCategory: 'events',
        detail: issues.length === 0 ? 'No urgent issue is still open' : `${count(issues.length, 'urgent issue')} still open`,
      },
    ];
    return { eventId, items: mergeFileRequirementOverrides(derived, persistedRequirements, visibleDocuments, suppliers, now) };
  }

  async closeGates(eventId: string, prisma: Prisma.TransactionClient = this.prisma) {
    const [matrix, event] = await Promise.all([
      this.buildForEvent(eventId, prisma),
      prisma.opsEvent.findUnique({ where: { id: eventId }, select: { status: true } }),
    ]);
    const byKey = new Map(matrix.items.map((item) => [item.key, item]));
    const afterEventDay = (key: string, label: string, item: FileRequirementMatrixItem | undefined) => event?.status === 'cancelled'
      ? { key, label, passed: true, detail: 'Not needed: the event was cancelled before event day' }
      : this.gate(key, label, item);
    const gates = [
      afterEventDay('documents', 'Deliverables', byKey.get('post_event_documents')),
      this.gate('billing', 'Billing and payments', byKey.get('billing_statement')),
      afterEventDay('logistics', 'Logistics', byKey.get('logistics')),
      this.gate('issues', 'Urgent issues', byKey.get('issues')),
      afterEventDay('feedback', 'Client feedback', byKey.get('client_feedback')),
      this.requestedFilesGate(matrix.items, event?.status === 'cancelled'),
    ];

    return {
      eventId,
      ready: gates.every((gate) => gate.passed),
      gates,
      missingKeys: gates.filter((gate) => !gate.passed).map((gate) => gate.key),
      matrix,
    };
  }

  private itemsForEvent(
    event: OpsEvent | null,
    documents: OpsDocument[],
    postEventDocuments: OpsPostEventDocument[],
    billingStatements: OpsBillingStatement[],
    milestones: OpsPaymentMilestone[],
    supplierReviews: OpsSupplierReview[],
    clientCloseoutResponse: { id: string; rating: number; submittedAt: Date } | null,
    storedConforme: { id: string } | null,
    digitalConforme: { id: string } | null,
    billingReferenceable: boolean,
  ): DerivedFileRequirementItem[] {
    return [
      this.signedConformeItem(documents, storedConforme, digitalConforme),
      this.postEventDocumentsItem(postEventDocuments),
      this.billingItem(billingStatements, milestones, billingReferenceable),
      this.floorplanItem(event),
      this.supplierReviewItem(supplierReviews),
      this.clientFeedbackItem(documents, postEventDocuments, clientCloseoutResponse),
    ];
  }

  private logisticsItem(record: { assetReturnsVerified: boolean; recordedAt: Date } | null): DerivedFileRequirementItem {
    const recorded = record?.assetReturnsVerified === true;
    return {
      key: 'logistics', label: 'Logistics', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin'],
      sourceWorkflow: 'closure', status: recorded ? 'complete' : 'missing', auditCategory: 'events',
      detail: recorded
        ? 'Rented items are back and checked'
        : 'Not recorded yet: check that rented items came back, then record it under Wrap up',
    };
  }

  private signedConformeItem(documents: OpsDocument[], stored: { id: string } | null, digital: { id: string } | null): DerivedFileRequirementItem {
    const hasApprovedFile = documents.some((document) => document.type === 'signed_conforme' && document.status === 'approved');
    const hasSignedFile = documents.some((document) => document.type === 'signed_conforme');
    const status = digital ? 'approved' : stored && hasApprovedFile ? 'submitted' : stored || hasSignedFile ? 'pending' : 'missing';
    return {
      key: 'signed_conforme', label: 'Signed conforme', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin', 'client'],
      sourceWorkflow: 'client_onboarding', status, uploadedAssetId: stored?.id, generatedDocumentId: digital?.id,
      auditCategory: 'documents',
      detail: digital ? 'Signed by the client and PMCM'
        : status === 'submitted' ? 'Signed copy uploaded and accepted'
          : status === 'pending' ? 'Signed copy uploaded; waiting for PMCM to accept it'
            : 'Not signed yet',
    };
  }

  private postEventDocumentsItem(documents: OpsPostEventDocument[]): DerivedFileRequirementItem {
    const pendingCount = documents.filter((document) => document.status !== 'submitted').length;
    return {
      key: 'post_event_documents', label: 'Post-event documents', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin', 'client'],
      sourceWorkflow: 'closure', status: trackedDeliverablesStatus(documents), generatedDocumentId: documents[0]?.id,
      auditCategory: 'documents',
      detail: documents.length === 0 ? 'No post-event documents added yet' : `${documents.length - pendingCount} of ${documents.length} submitted`,
    };
  }

  private billingItem(statements: OpsBillingStatement[], milestones: OpsPaymentMilestone[], referenceable: boolean): DerivedFileRequirementItem {
    const unpaid = milestones.filter((milestone) => milestone.status !== 'paid' || milestone.remainingBalance > 0).length;
    return {
      key: 'billing_statement', label: 'Billing and payments', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin', 'client'],
      sourceWorkflow: 'commercial', status: statements.length > 0 && milestones.length > 0 && unpaid === 0 ? 'complete' : 'pending',
      generatedDocumentId: referenceable ? statements[0]?.id : undefined, auditCategory: 'finance',
      detail: statements.length === 0 ? 'No billing statement yet'
        : unpaid === 0 ? `All ${count(milestones.length, 'payment')} paid`
          : `${unpaid} of ${count(milestones.length, 'payment')} still unpaid`,
    };
  }

  private floorplanItem(event: OpsEvent | null): DerivedFileRequirementItem {
    return {
      key: 'official_floorplan', label: 'Official floorplan', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin', 'client', 'coordinator'],
      sourceWorkflow: 'floorplans', status: event?.floorPlanStatus === 'approved' ? 'approved' : 'pending',
      auditCategory: 'events', detail: event?.floorPlanStatus === 'approved' ? 'Official layout approved' : 'Official layout not approved yet',
    };
  }

  private supplierReviewItem(reviews: OpsSupplierReview[]): DerivedFileRequirementItem {
    return {
      key: 'supplier_reviews', label: 'Supplier reviews', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin'],
      sourceWorkflow: 'supplier_network', status: reviews.length > 0 ? 'complete' : 'missing', auditCategory: 'suppliers',
      detail: reviews.length === 0 ? 'No supplier reviewed yet' : `${count(reviews.length, 'supplier review')} recorded`,
    };
  }

  private clientFeedbackItem(documents: OpsDocument[], postEventDocuments: OpsPostEventDocument[], response: { id: string; rating: number; submittedAt: Date } | null): DerivedFileRequirementItem {
    const feedbackDocs = [
      ...postEventDocuments.filter((document) => ['client feedback', 'client feedback form'].includes(document.title.trim().toLowerCase()) && document.status === 'submitted'),
      ...documents.filter((document) => document.type === 'client_feedback' && ['submitted', 'approved'].includes(document.status)),
    ];
    return {
      key: 'client_feedback', label: 'Client feedback', ownerRole: 'client', visibleToRoles: ['pmcm-admin', 'client'],
      sourceWorkflow: 'closure', status: feedbackDocs.length > 0 || response ? 'submitted' : 'missing',
      uploadedAssetId: feedbackDocs[0]?.id, auditCategory: 'documents',
      detail: response ? `The client rated the event ${response.rating} out of 5`
        : feedbackDocs.length > 0 ? 'Client feedback file received' : "Waiting for the client's feedback",
    };
  }

  private requestedFilesGate(items: FileRequirementMatrixItem[], cancelled: boolean) {
    if (cancelled) return { key: 'requested_files', label: 'Requested files', passed: true, detail: 'Not needed: the event was cancelled' };
    const open = items.filter((item) => item.origin === 'custom' && item.required && item.status !== 'approved').map((item) => item.label);
    return {
      key: 'requested_files',
      label: 'Requested files',
      passed: open.length === 0,
      detail: open.length === 0 ? 'Every required file is approved' : `Not approved yet: ${open.join(', ')}`,
    };
  }

  private gate(key: string, label: string, item: FileRequirementMatrixItem | undefined) {
    return {
      key,
      label,
      passed: item ? ['submitted', 'generated', 'approved', 'complete'].includes(item.status) : false,
      detail: item?.detail ?? 'Requirement missing from file matrix',
    };
  }
}
