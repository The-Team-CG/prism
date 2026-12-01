import { ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ConformeBillingService } from './conforme-billing.service';

type Proposal = { versionNumber: number; title: string; approvedOption: string | null; alternativeCostEstimateId: string | null };
type Contract = { contractSubtotal: number | null; contractVatAmount: number | null; contractTotal: number | null };

 /** A post-event addendum the client signed: one charge billed, one waived, with VAT. */
const signedAddendum = {
  id: 'pea_1', eventId: 'evt_1', status: 'completed', statementId: null,
  document: {
    kind: 'addendum', purpose: 'post_event', number: 'CF-2026-ABC123-P1', version: 1, issuedOn: '2026-12-01', title: 'Post-event addendum', summary: '',
    client: { companyName: 'HIMAP', contactName: 'Ana Reyes', email: 'ana@example.test' },
    event: { name: 'HIMAP Year End Party', date: '2026-12-10', venue: 'Makati' },
    lines: [
      { label: 'Extra hour of lights and sound', detail: '', amount: 8_000, waived: false },
      { label: 'Late venue exit fee', detail: '', amount: 5_000, waived: true },
    ],
    previousTotal: 246_400, subtotal: 8_000, vatRate: 0.12, vatAmount: 960, total: 8_960, newTotal: 255_360,
    paymentTerms: [{ label: 'Post-event charges', dueOn: '2026-12-08', amount: 8_960 }],
    payTo: [{ label: 'BPI', details: '0000-0000' }],
  },
};

type Billed = { statements?: string[]; sources?: Array<{ eventId: string; idempotencyKey: string | null }> };

function fixture(options: { proposals?: Record<string, Proposal | null>; contracts?: Record<string, Contract>; billed?: Billed } = {}) {
  const proposals = options.proposals ?? { evt_1: { versionNumber: 2, title: 'Gala full service', approvedOption: 'B', alternativeCostEstimateId: 'ce_b' } };
  const contracts = options.contracts ?? { evt_1: { contractSubtotal: 450_000, contractVatAmount: 54_000, contractTotal: 504_000 } };
  const prisma = {
    opsEvent: {
      findMany: vi.fn(async () => Object.keys(proposals).map((id) => ({ id }))),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => contracts[where.id] ?? { contractSubtotal: null, contractVatAmount: null, contractTotal: null }),
    },
    opsBillingSource: {
      findMany: vi.fn(async () => options.billed?.sources ?? []),
      findUnique: vi.fn(async () => ({ status: (options.billed?.sources ?? []).some((row) => row.idempotencyKey?.startsWith('conforme-billing-source:')) ? 'approved' : 'draft' })),
    },
    opsBillingStatement: { findMany: vi.fn(async () => (options.billed?.statements ?? []).map((eventId) => ({ eventId }))) },
    opsProposalVersion: { findFirst: vi.fn(async ({ where }: { where: { eventId: string } }) => proposals[where.eventId] ?? null) },
    opsPostEventAddendum: {
      findUnique: vi.fn(async () => signedAddendum),
      update: vi.fn(async () => ({})),
    },
  };
  const billing = {
    createBillingSource: vi.fn(async (eventId: string) => ({ id: `src_${eventId}`, status: 'draft' })),
    approveBillingSource: vi.fn(async () => ({})),
    generateBillingStatement: vi.fn(async (eventId: string) => ({ id: `bill_${eventId}` })),
    sendBillingStatement: vi.fn(async () => ({})),
  };
  const audits: unknown[] = [];
  const service = new ConformeBillingService(prisma as never, billing as never, { write: vi.fn(async (entry: unknown) => audits.push(entry)) } as never);
  return { service, prisma, billing, audits };
}

describe('ConformeBillingService (UAT 5.3)', () => {
  it('issues the billing statement from the signed conforme amounts (chosen option, VAT) on 50% down / balance terms', async () => {
    const { service, billing } = fixture();

    await expect(service.issuePending()).resolves.toEqual([{ eventId: 'evt_1', status: 'issued', statementId: 'bill_evt_1' }]);

    expect(billing.createBillingSource).toHaveBeenCalledWith('evt_1', expect.objectContaining({
      sourceLabel: 'Signed conforme · proposal v2 (Option B)',
      lineItems: [{ label: 'Gala full service (Option B)', amount: 450_000 }, { label: '12% VAT', amount: 54_000 }],
      paymentSchedule: [{ label: 'Downpayment (50%)', percentage: 50 }, { label: 'Balance', percentage: 50 }],
      paymentTermsPolicy: 'standard',
    }), expect.objectContaining({ role: 'system' }));
    expect(billing.approveBillingSource).toHaveBeenCalledWith('evt_1', 'src_evt_1', expect.anything(), expect.anything());
    expect(billing.generateBillingStatement).toHaveBeenCalledWith('evt_1', 'src_evt_1', expect.anything(), expect.objectContaining({ actorRole: 'system' }), 'conforme-billing-statement:evt_1');

    // A conforme statement waits for PMCM to send it (UAT 5.3: commercial issues the billing statement).
    expect(billing.sendBillingStatement).not.toHaveBeenCalled();

    // Tried once per event: the next sweep leaves it alone.
    await expect(service.issuePending()).resolves.toEqual([]);
    expect(billing.createBillingSource).toHaveBeenCalledOnce();
  });

  it('leaves billing to PMCM for an event already billed, a conforme signed without amounts, or missing payment details', async () => {
    const billed = fixture({ billed: { statements: ['evt_1'] } });
    await expect(billed.service.issuePending()).resolves.toEqual([]);
    expect(billed.billing.createBillingSource).not.toHaveBeenCalled();

    const pmcmSource = fixture({ billed: { sources: [{ eventId: 'evt_1', idempotencyKey: null }] } });
    await expect(pmcmSource.service.issuePending()).resolves.toEqual([]);

    // A source the sweep made whose statement failed is finished on the next run, without approving it twice.
    const retry = fixture({ billed: { sources: [{ eventId: 'evt_1', idempotencyKey: 'conforme-billing-source:evt_1' }] } });
    await expect(retry.service.issuePending()).resolves.toEqual([{ eventId: 'evt_1', status: 'issued', statementId: 'bill_evt_1' }]);
    expect(retry.billing.approveBillingSource).not.toHaveBeenCalled();

    const unsignedAmounts = fixture({ proposals: { evt_2: { versionNumber: 1, title: 'Options', approvedOption: null, alternativeCostEstimateId: null } }, contracts: {} });
    await expect(unsignedAmounts.service.issuePending()).resolves.toEqual([{ eventId: 'evt_2', status: 'skipped', reason: 'no_contract_amounts' }]);
    expect(unsignedAmounts.billing.createBillingSource).not.toHaveBeenCalled();
    expect(unsignedAmounts.audits).toHaveLength(1);

    const noDetails = fixture();
    noDetails.billing.generateBillingStatement.mockRejectedValueOnce(new ConflictException('Add PMCM payment details in Finance > Payment details before issuing a statement.'));
    await expect(noDetails.service.issuePending()).resolves.toEqual([{ eventId: 'evt_1', status: 'failed', reason: expect.stringContaining('payment details') }]);
    expect(noDetails.audits).toHaveLength(1);
  });

  it('sends the supplementary statement for a signed post-event addendum at once, billing the charge and its VAT', async () => {
    const { service, billing, prisma } = fixture();

    await expect(service.issueForPostEventAddendum('pea_1')).resolves.toEqual({ eventId: 'evt_1', status: 'issued', statementId: 'bill_evt_1' });

    expect(billing.createBillingSource).toHaveBeenCalledWith('evt_1', expect.objectContaining({
      lineItems: [{ label: 'Extra hour of lights and sound', amount: 8_000 }, { label: '12% VAT', amount: 960 }],
    }), expect.anything());
    expect(prisma.opsPostEventAddendum.update).toHaveBeenCalledWith({ where: { id: 'pea_1' }, data: { billingSourceId: 'src_evt_1', statementId: 'bill_evt_1' } });
    expect(billing.sendBillingStatement).toHaveBeenCalledWith('evt_1', 'bill_evt_1', expect.objectContaining({ role: 'system' }));
  });
});
