import { describe, expect, it } from 'vitest';
import { buildStageChecklist, type StageChecklistInputs } from './event-read-models.stage-checklist';

const base: StageChecklistInputs = {
  stage: 'briefing_proposal',
  todayKey: '2026-12-02',
  briefingsCount: 0,
  ocularVisit: null,
  quoteRequestsCount: 0,
  openQuoteRequestsCount: 0,
  quotesReceivedCount: 0,
  selectedSupplierCount: 0,
  issuedProposalCount: 0,
  proposalClientStatus: null,
  proposalApprovedAt: null,
  conforme: null,
  invitation: null,
  lastConformeReminderAt: null,
  billingStatementsCount: 0,
  nextUnpaidMilestone: null,
  coordinatorAssignmentsCount: 0,
  pendingCoordinatorCount: 0,
  approvedFloorplan: false,
  floorPlanDraftsCount: 0,
  runSheetSegmentsCount: 0,
  guestRosterCount: 0,
  openTaskCount: 0,
  openIssueCount: 0,
  guestCheckInsCount: 0,
  closeGates: [],
};

const detail = (input: StageChecklistInputs, key: string) => buildStageChecklist(input).find((item) => item.key === key);

describe('stage checklist', () => {
  it('says whether the client has the invitation the briefing waits on', () => {
    expect(detail(base, 'briefing')?.detail).toBe('Waiting for the client · invitation not sent');
    expect(detail({ ...base, invitation: { status: 'sent', sentAt: '2026-11-20T02:00:00.000Z', openedAt: null } }, 'briefing')?.detail)
      .toBe('Waiting for the client · invitation sent Nov 20, not opened');
    expect(detail({ ...base, invitation: { status: 'opened', sentAt: '2026-11-20T02:00:00.000Z', openedAt: '2026-11-21T02:00:00.000Z' } }, 'briefing')?.detail)
      .toBe('Waiting for the client · invitation opened Nov 21');
  });

  it('counts how long the conforme has waited, when the client was last reminded, and turns late after five days', () => {
    const conforme = { ...base, stage: 'conforme' as const, conforme: { status: 'awaiting_client', createdAt: '2026-11-26T02:00:00.000Z', completedAt: null } };
    expect(detail(conforme, 'client-signature')).toMatchObject({ detail: 'Waiting 6 days · no reminder yet', status: 'late' });
    expect(detail({ ...conforme, lastConformeReminderAt: '2026-11-29T02:00:00.000Z' }, 'client-signature')?.detail).toBe('Waiting 6 days · last reminder Nov 29');
  });
});
