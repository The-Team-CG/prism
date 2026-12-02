import { describe, expect, it, vi } from 'vitest';
import { FileRequirementsMatrixService } from './file-requirements-matrix.service';

function createPrisma() {
  const event = {
    id: 'evt_file',
    floorPlanStatus: 'approved',
  };
  const documents = [
    { id: 'doc_conforme', eventId: 'evt_file', type: 'signed_conforme', status: 'approved' },
    { id: 'doc_report', eventId: 'evt_file', type: 'post_event_report', status: 'submitted' },
    { id: 'doc_feedback', eventId: 'evt_file', type: 'client_feedback', status: 'submitted' },
  ];
  const postEventDocuments = [{ id: 'post_feedback', eventId: 'evt_file', title: 'Client feedback', status: 'submitted' }];
  const billingStatements = [{ id: 'bill_1', eventId: 'evt_file' }];
  const milestones = [{ id: 'pay_1', eventId: 'evt_file', status: 'paid', remainingBalance: 0 }];
  const supplierReviews = [{ id: 'rev_1', eventId: 'evt_file' }];
  const storedConforme: { id: string } | null = { id: 'obj_conforme' };
  const digitalConforme: { id: string } | null = null;
  const closeoutResponse: { id: string; rating: number; submittedAt: Date } | null = null;
  return {
    opsUrgentIssue: { findMany: vi.fn(async () => [] as Array<{ id: string; status: string; severity: string }>) },
    opsEvent: { findUnique: vi.fn(async () => event) },
    opsDocument: { findMany: vi.fn(async () => documents) },
    opsPostEventDocument: { findMany: vi.fn(async () => postEventDocuments) },
    opsBillingStatement: { findMany: vi.fn(async () => billingStatements) },
    opsPaymentMilestone: { findMany: vi.fn(async () => milestones) },
    opsSupplierReview: { findMany: vi.fn(async () => supplierReviews) },
    opsStoredObject: {
      findFirst: vi.fn(async (): Promise<{ id: string } | null> => storedConforme),
      findMany: vi.fn(async () => [] as Array<{ id: string; lifecycleState: string; ownerRecordType: string; ownerRecordId: string }>),
    },
    opsSupplierQuoteRequest: { findMany: vi.fn(async () => [] as Array<{ supplierId: string | null; supplierName: string }>) },
    opsConformeExecution: { findFirst: vi.fn(async (): Promise<{ id: string } | null> => digitalConforme) },
    opsClientCloseoutResponse: { findUnique: vi.fn(async (): Promise<{ id: string; rating: number; submittedAt: Date } | null> => closeoutResponse) },
    opsFileRequirement: { findMany: vi.fn(async () => [] as unknown[]) },
    opsLogisticsCompletion: { findUnique: vi.fn(async (): Promise<{ assetReturnsVerified: boolean; recordedAt: Date } | null> => logisticsRecord) },
  };
}

// Set per test: the PMCM logistics record feeding the logistics close gate.
let logisticsRecord: { assetReturnsVerified: boolean; recordedAt: Date } | null = null;

describe('logistics close gate', () => {
  it('stays blocked without a PMCM record and passes once asset returns are verified, without exposing notes', async () => {
    const missing = await new FileRequirementsMatrixService(createPrisma() as never).closeGates('evt_file');
    const missingLogistics = missing.gates.find((gate) => gate.key === 'logistics');
    expect(missingLogistics?.passed).toBe(false);
    expect(missing.missingKeys).toContain('logistics');

    logisticsRecord = { assetReturnsVerified: true, recordedAt: new Date('2026-10-18T09:00:00Z') };
    const recorded = await new FileRequirementsMatrixService(createPrisma() as never).closeGates('evt_file');
    expect(recorded.gates.find((gate) => gate.key === 'logistics')?.passed).toBe(true);
    expect(JSON.stringify(recorded)).not.toMatch(/privateNotes|completionSummary/);
    logisticsRecord = null;
  });

  it('holds archiving until every required file PMCM asked for is approved, and lets a cancelled event go without them', async () => {
    const permit = { id: 'freq_permit', eventId: 'evt_file', key: 'venue_permit', label: 'Venue permit', ownerRole: 'client', visibleToRoles: ['pmcm-admin', 'client'], required: true, dueAt: null, sourceWorkflow: 'custom', isCustom: true, notes: null, revision: 1, targetSupplierIds: [], announcedTo: [] };
    const optional = { ...permit, id: 'freq_logo', key: 'logo', label: 'Logo', required: false };
    const prisma = createPrisma();
    prisma.opsFileRequirement.findMany.mockResolvedValue([permit, optional]);

    const open = (await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file')).gates.find((gate) => gate.key === 'requested_files');
    expect(open).toMatchObject({ label: 'Requested files', passed: false, detail: 'Not approved yet: Venue permit' });

    prisma.opsDocument.findMany.mockResolvedValue([{ id: 'doc_permit', eventId: 'evt_file', type: 'venue_permit', status: 'approved', validationStatus: 'accepted', uploadedAt: new Date() }] as never);
    const approved = (await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file')).gates.find((gate) => gate.key === 'requested_files');
    expect(approved?.passed).toBe(true);

    prisma.opsDocument.findMany.mockResolvedValue([]);
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_file', floorPlanStatus: 'approved', status: 'cancelled' } as never);
    const cancelled = (await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file')).gates.find((gate) => gate.key === 'requested_files');
    expect(cancelled?.passed).toBe(true);
  });

  it('waives the after-event-day gates for a cancelled event but still requires billing and resolved issues', async () => {
    const prisma = createPrisma();
    prisma.opsEvent.findUnique.mockResolvedValue({ id: 'evt_file', floorPlanStatus: 'approved', status: 'cancelled' } as never);
    prisma.opsPostEventDocument.findMany.mockResolvedValue([]);
    prisma.opsDocument.findMany.mockResolvedValue([]);
    prisma.opsPaymentMilestone.findMany.mockResolvedValue([{ id: 'fee', eventId: 'evt_file', status: 'pending', remainingBalance: 25000 }]);

    const gates = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');

    expect(gates.missingKeys).toEqual(['billing']);
  });
});

describe('FileRequirementsMatrixService', () => {
  it('builds matrix items and close gates from event-scoped records', async () => {
    const prisma = createPrisma();
    const service = new FileRequirementsMatrixService(prisma as never);

    const matrix = await service.buildForEvent('evt_file');
    const closeGates = await service.closeGates('evt_file');

    expect(matrix.eventId).toBe('evt_file');
    expect(matrix.items.map((item) => item.key)).toEqual([
      'signed_conforme',
      'post_event_documents',
      'billing_statement',
      'official_floorplan',
      'supplier_reviews',
      'client_feedback',
      'logistics',
      'issues',
    ]);
    expect(matrix.items.find((item) => item.key === 'supplier_reviews')?.visibleToRoles).toEqual(['pmcm-admin']);
    expect(closeGates.ready).toBe(false);
    expect(closeGates.missingKeys).toEqual(['logistics']);
    expect(closeGates.gates.map(gate => gate.key)).toEqual(['documents', 'billing', 'logistics', 'issues', 'feedback', 'requested_files']);
    expect(prisma.opsDocument.findMany).toHaveBeenCalledWith({ where: { eventId: 'evt_file' } });
  });

  it('attributes each stored upload to the supplier that owns it and evaluates every selected supplier', async () => {
    const prisma = createPrisma();
    prisma.opsFileRequirement.findMany.mockResolvedValue([
      { key: 'insurance_certificate', label: 'Insurance certificate', ownerRole: 'supplier', visibleToRoles: ['pmcm-admin', 'supplier'], required: true, dueAt: new Date('2026-10-01T00:00:00.000Z'), sourceWorkflow: 'custom', isCustom: true, notes: null, revision: 0 },
    ] as never);
    prisma.opsDocument.findMany.mockResolvedValue([
      { id: 'doc_a', eventId: 'evt_file', type: 'insurance_certificate', status: 'submitted', validationStatus: 'accepted', uploadedAt: new Date('2026-10-10T00:00:00.000Z'), storageKey: 'obj_a' },
    ] as never);
    prisma.opsStoredObject.findMany.mockResolvedValue([
      { id: 'obj_a', lifecycleState: 'stored', ownerRecordType: 'supplier', ownerRecordId: 'supplier_a' },
    ]);
    prisma.opsSupplierQuoteRequest.findMany.mockResolvedValue([
      { supplierId: 'supplier_a', supplierName: 'Atlas Sound' },
      { supplierId: 'supplier_b', supplierName: 'Bright Lights' },
      { supplierId: 'supplier_a', supplierName: 'Atlas Sound' },
      { supplierId: null, supplierName: 'Unlinked quote' },
    ]);

    const matrix = await new FileRequirementsMatrixService(prisma as never).buildForEvent('evt_file', undefined, new Date('2026-10-20T00:00:00.000Z'));

    expect(prisma.opsSupplierQuoteRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { eventId: 'evt_file', status: 'selected' } }));
    expect(prisma.opsStoredObject.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['obj_a'] } } }));
    const item = matrix.items.find((candidate) => candidate.key === 'insurance_certificate');
    expect(item?.supplierFulfilments).toMatchObject([
      { supplierId: 'supplier_a', supplierName: 'Atlas Sound', status: 'submitted', overdue: false, validationStatus: 'accepted', uploadedAssetId: 'doc_a', uploadedObjectId: 'obj_a' },
      { supplierId: 'supplier_b', supplierName: 'Bright Lights', status: 'missing', overdue: true },
    ]);
    expect(item).toMatchObject({ status: 'missing', overdue: true });
    expect(item).not.toHaveProperty('uploadedObjectId');
  });

  it('does not let a signed conforme or generic report clear pending tracked deliverables', async () => {
    const prisma = createPrisma();
    prisma.opsPostEventDocument.findMany.mockResolvedValue([
      { id: 'ped_report', eventId: 'evt_file', title: 'Completion report', status: 'pending' },
      { id: 'post_feedback', eventId: 'evt_file', title: 'Client feedback', status: 'submitted' },
    ]);
    const result = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');
    expect(result.missingKeys).toContain('documents');
  });

  it('requires confirmed bytes for scanned conformes and accepts a completed digital execution without a file', async () => {
    const prisma = createPrisma();
    const service = new FileRequirementsMatrixService(prisma as never);
    prisma.opsStoredObject.findFirst.mockResolvedValue(null);
    const pending = (await service.buildForEvent('evt_file')).items.find(item => item.key === 'signed_conforme');
    expect(pending).toMatchObject({ status: 'pending', uploadedAssetId: undefined });

    prisma.opsConformeExecution.findFirst.mockResolvedValue({ id: 'cfx_completed' });
    const completed = (await service.buildForEvent('evt_file')).items.find(item => item.key === 'signed_conforme');
    expect(completed).toMatchObject({ status: 'approved', generatedDocumentId: 'cfx_completed' });
  });

  it('counts submitted client closeout feedback without substituting guest or supplier feedback', async () => {
    const prisma = createPrisma();
    prisma.opsDocument.findMany.mockResolvedValue([]);
    prisma.opsPostEventDocument.findMany.mockResolvedValue([]);
    prisma.opsClientCloseoutResponse.findUnique.mockResolvedValue({ id: 'response_client', rating: 5, submittedAt: new Date() });
    const result = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');
    expect(result.missingKeys).not.toContain('feedback');
    expect(result.missingKeys).toContain('documents');
  });

  it('does not report an absent deliverables checklist as complete', async () => {
    const prisma = createPrisma();
    prisma.opsPostEventDocument.findMany.mockResolvedValue([]);
    const result = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');
    expect(result.missingKeys).toContain('documents');
  });

  it('blocks unresolved urgent issues independently of supplier reviews', async () => {
    const prisma = createPrisma();
    prisma.opsUrgentIssue.findMany.mockResolvedValue([{ id: 'issue_1', status: 'open', severity: 'critical' }]);
    const result = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');
    expect(result.missingKeys).toContain('issues');
    expect(prisma.opsUrgentIssue.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { eventId: 'evt_file', status: { not: 'resolved' } } }));
  });

  it('does not treat an empty payment schedule as fully paid', async () => {
    const prisma = createPrisma();
    prisma.opsPaymentMilestone.findMany.mockResolvedValue([]);
    const result = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');
    expect(result.missingKeys).toContain('billing');
  });

  it('does not treat supplier feedback or a blank client form as client feedback', async () => {
    const prisma = createPrisma();
    prisma.opsPostEventDocument.findMany.mockResolvedValue([{ id: 'blank', eventId: 'evt_file', title: 'Client feedback', status: 'pending' }]);
    prisma.opsDocument.findMany.mockResolvedValue([{ id: 'supplier', eventId: 'evt_file', type: 'supplier_feedback', status: 'submitted' }]);
    const result = await new FileRequirementsMatrixService(prisma as never).closeGates('evt_file');
    expect(result.missingKeys).toContain('feedback');
  });
});

describe('FileRequirementsMatrixService audiences', () => {
  /** A custom requirement bound to a client document, and a billing statement that may or may not be sent. */
  function matrixPrisma(billingSentAt: Date | null) {
    const base = createPrisma();
    const requirements = [{
      key: 'insurance_certificate', label: 'Insurance certificate', ownerRole: 'pmcm-admin', visibleToRoles: ['pmcm-admin', 'client', 'supplier'],
      required: true, dueAt: null, sourceWorkflow: 'custom', isCustom: true, notes: null, revision: 1,
    }];
    const documents = [{ id: 'doc_insurance', eventId: 'evt_file', type: 'insurance_certificate', status: 'submitted', validationStatus: 'accepted', uploadedAt: new Date('2026-10-01T00:00:00Z'), storageKey: 'obj_client_doc' }];
    return {
      ...base,
      opsDocument: { findMany: vi.fn(async () => documents) },
      opsFileRequirement: { findMany: vi.fn(async () => requirements) },
      opsStoredObject: { ...base.opsStoredObject, findMany: vi.fn(async () => [{ id: 'obj_client_doc', usage: 'client_document', ownerRecordType: 'event', ownerRecordId: 'evt_file', lifecycleState: 'stored', deletedAt: null }]) },
      opsBillingStatement: { findMany: vi.fn(async () => [{ id: 'bill_1', eventId: 'evt_file', sentAt: billingSentAt }]) },
    };
  }
  const itemFor = (matrix: { items: Array<{ key: string }> }, key: string) => matrix.items.find((item) => item.key === key) as Record<string, unknown> | undefined;
  const now = new Date('2026-10-20T00:00:00Z');

  it('references a bound file only for an audience that may download it, and never a supplier', async () => {
    const service = (prisma: ReturnType<typeof matrixPrisma>) => new FileRequirementsMatrixService(prisma as never);
    const pmcm = await service(matrixPrisma(null)).buildForEvent('evt_file', undefined, now);
    const client = await service(matrixPrisma(null)).buildForEvent('evt_file', undefined, now, { role: 'client' });
    const supplier = await service(matrixPrisma(null)).buildForEvent('evt_file', undefined, now, { role: 'supplier', supplierId: 'sup_1' });

    expect(itemFor(pmcm, 'insurance_certificate')).toMatchObject({ status: 'submitted', uploadedObjectId: 'obj_client_doc' });
    expect(itemFor(client, 'insurance_certificate')).toMatchObject({ status: 'submitted', uploadedObjectId: 'obj_client_doc' });
    expect(itemFor(supplier, 'insurance_certificate')).toMatchObject({ status: 'missing' });
    expect(itemFor(supplier, 'insurance_certificate')?.uploadedObjectId).toBeUndefined();
    expect(itemFor(supplier, 'insurance_certificate')?.uploadedAssetId).toBeUndefined();
  });

  it('references the billing statement for a client only once PMCM has sent it', async () => {
    const unsent = await new FileRequirementsMatrixService(matrixPrisma(null) as never).buildForEvent('evt_file', undefined, now, { role: 'client' });
    const sent = await new FileRequirementsMatrixService(matrixPrisma(new Date('2026-10-19T00:00:00Z')) as never).buildForEvent('evt_file', undefined, now, { role: 'client' });
    const pmcm = await new FileRequirementsMatrixService(matrixPrisma(null) as never).buildForEvent('evt_file', undefined, now);

    expect(itemFor(unsent, 'billing_statement')?.generatedDocumentId).toBeUndefined();
    expect(itemFor(sent, 'billing_statement')?.generatedDocumentId).toBe('bill_1');
    expect(itemFor(pmcm, 'billing_statement')?.generatedDocumentId).toBe('bill_1');
  });
});
