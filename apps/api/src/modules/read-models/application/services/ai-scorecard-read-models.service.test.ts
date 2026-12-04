import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AiScorecardReadModelsService } from './ai-scorecard-read-models.service';

const now = new Date('2026-12-20T00:00:00.000Z');
const suggestion = (id: string, eventId: string | null, overrides: Record<string, unknown> = {}) => ({
  id, eventId, featureName: 'P.R.I.S.M small jobs', status: 'approved', approvedBy: 'Joy', approvedAt: new Date('2026-12-05T01:00:00.000Z'),
  requestedAt: new Date('2026-12-05T00:00:00.000Z'), declineReason: null, skippedSteps: [], verifiedOutcome: null, verifiedAt: null, expiresAt: null, ...overrides,
});

function prisma() {
  return {
    opsAiApprovalRecord: { findMany: vi.fn(async () => [
      suggestion('gala_yes', 'evt_gala'),
      suggestion('gala_unanswered', 'evt_gala', { status: 'pending_human_approval', approvedBy: null, approvedAt: null, expiresAt: new Date('2026-12-08T00:00:00.000Z') }),
      suggestion('launch_yes', 'evt_launch'),
      suggestion('no_event', null),
    ]) },
    opsUrgentIssue: { findMany: vi.fn(async () => [
      { eventId: 'evt_gala', resolvedAt: new Date('2026-12-05T01:00:00.000Z'), slaDueAt: new Date('2026-12-05T02:00:00.000Z') },
      { eventId: 'evt_launch', resolvedAt: new Date('2026-12-05T03:00:00.000Z'), slaDueAt: new Date('2026-12-05T02:00:00.000Z') },
    ]) },
    opsEvent: { findMany: vi.fn(async () => [{ id: 'evt_gala', eventType: 'Gala Dinner' }, { id: 'evt_launch', eventType: 'Product Launch' }]) },
    opsAiActionRun: { count: vi.fn(async () => 1) },
    opsAiAuditLog: { findMany: vi.fn(async () => [{ inputTokens: 900, outputTokens: 100 }]) },
    opsInquiry: { findMany: vi.fn(async () => [
      { eventType: 'Gala Dinner', createdAt: hours(0), pendingAt: null, acceptedAt: hours(20), declinedAt: null },
      { eventType: 'Product Launch', createdAt: hours(0), pendingAt: null, acceptedAt: null, declinedAt: hours(40) },
    ]) },
    opsFloorPlanDraft: { findMany: vi.fn(async ({ where }: { where: { sourceType: unknown } }) => (where.sourceType === 'client_preference'
      ? [{ eventId: 'evt_gala', submittedAt: hours(0), reviewedAt: null }, { eventId: 'evt_launch', submittedAt: hours(0), reviewedAt: null }]
      : [{ eventId: 'evt_gala', submittedAt: hours(30) }])) },
    opsSupplierQuoteRequest: { findMany: vi.fn(async () => [
      { eventId: 'evt_gala', createdAt: hours(0), quotes: [{ createdAt: hours(60) }] },
      { eventId: 'evt_launch', createdAt: hours(0), quotes: [{ createdAt: hours(10) }] },
    ]) },
  };
}

function hours(count: number) {
  return new Date(Date.UTC(2026, 11, 1, count));
}

const allow = { requireActorRole: vi.fn(async () => undefined) };
const pmcm = { role: 'pmcm-admin', name: 'Joy' } as never;

describe('AiScorecardReadModelsService', () => {
  it('keeps one kind of event, counts an unanswered suggestion past its deadline as run out of time, and adds failed steps and AI use', async () => {
    const db = prisma();
    const card = await new AiScorecardReadModelsService(db as never, allow as never).scorecard({ month: '2026-12', category: 'gala' }, pmcm, now);

    expect(card.suggestions).toMatchObject({ total: 2, saidYes: 1, ranOutOfTime: 1, waiting: 0, failedSteps: 1 });
    expect(card.urgentProblems).toEqual({ handled: 1, onTime: 1, late: 0 });
    expect(card.aiUse).toEqual({ runs: 1, inputTokens: 900, outputTokens: 100 });
    expect(db.opsAiActionRun.count).toHaveBeenCalledWith({ where: { approvalRecordId: { in: ['gala_yes', 'gala_unanswered'] }, status: 'failed' } });
    expect(db.opsAiAuditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ eventId: { in: ['evt_gala'] } }) }));
    expect(card.onTimeTargets.map(({ stage, met, missed }) => ({ stage, met, missed }))).toEqual([
      { stage: 'inquiry_reply', met: 1, missed: 0 },
      { stage: 'floor_plan_reply', met: 1, missed: 0 },
      { stage: 'supplier_quote', met: 0, missed: 1 },
    ]);
  });

  it('counts every suggestion, with or without an event, when no kind of event is chosen', async () => {
    const db = prisma();
    const card = await new AiScorecardReadModelsService(db as never, allow as never).scorecard({ month: '2026-12' }, pmcm, now);

    expect(card.suggestions.total).toBe(4);
    expect(card.urgentProblems).toEqual({ handled: 2, onTime: 1, late: 1 });
    expect(db.opsEvent.findMany).not.toHaveBeenCalled();
  });

  it('is for PMCM admins only', async () => {
    const deny = { requireActorRole: vi.fn(async () => { throw new ForbiddenException('Not allowed'); }) };
    const db = prisma();

    await expect(new AiScorecardReadModelsService(db as never, deny as never).scorecard({}, { role: 'coordinator', name: 'Maria' } as never, now)).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.opsAiApprovalRecord.findMany).not.toHaveBeenCalled();
  });
});
