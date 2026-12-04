import { describe, expect, it, vi } from 'vitest';
import { AiInquiryRecords } from './ai-inquiry-records.service';

type Draft = { id: string; inquiryId: string; subject: string; body: string; createdAt: Date; approval: { status: string; aiAuditLogId: string } };

type Row = Record<string, unknown> & { id: string; aiAuditLogId?: string };

function transaction(records: Row[], audits: Array<{ id: string; sanitizedPayload: unknown }>, drafts: Draft[] = [], followUps: Row[] = []) {
  return {
    opsConformeCommsDraft: { findMany: vi.fn(async () => drafts) },
    opsAiApprovalRecord: {
      findMany: vi.fn(async ({ where }: { where: { featureName?: string } }) => (where.featureName ? records : followUps)),
      deleteMany: vi.fn(async () => ({ count: records.length })),
    },
    opsAiAuditLog: {
      findMany: vi.fn(async () => audits),
      update: vi.fn(async () => undefined),
    },
  };
}

describe('AiInquiryRecords', () => {
  it('does nothing and touches no table when no inquiry was erased', async () => {
    const tx = transaction([], []);
    await expect(new AiInquiryRecords().eraseForInquiries([], tx as never)).resolves.toEqual({ surfaces: [], touchedRecords: 0 });
    expect(tx.opsAiApprovalRecord.findMany).not.toHaveBeenCalled();
  });

  it('only looks for triage advice that belongs to the erased inquiries', async () => {
    const tx = transaction([], []);
    const result = await new AiInquiryRecords().eraseForInquiries(['inq_1', 'inq_2'], tx as never);

    expect(result).toEqual({ surfaces: [], touchedRecords: 0 });
    expect(tx.opsAiApprovalRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        featureName: 'FR-AI-01',
        OR: [
          { sourceDispatchId: { startsWith: 'inquiry-triage:inq_1:' } },
          { sourceDispatchId: { startsWith: 'inquiry-triage:inq_2:' } },
        ],
      },
    }));
    expect(tx.opsAiApprovalRecord.deleteMany).not.toHaveBeenCalled();
  });

  it('deletes the advice and strips the applicant wording from its audit row, keeping route evidence', async () => {
    const route = { routeRevision: 'r'.repeat(64), routePolicyOutcome: 'test_data_approved', endpointPolicyId: 'anthropic-direct' };
    const tx = transaction(
      [{ id: 'rec_1', aiAuditLogId: 'aia_req_1' }],
      [{ id: 'aia_req_1', sanitizedPayload: { message: 'We need a venue for 200 guests', inquiryId: '[identifier redacted]', _aiGatewayRoute: route } }],
    );

    const result = await new AiInquiryRecords().eraseForInquiries(['inq_1'], tx as never);

    expect(result).toEqual({ surfaces: ['ai_triage'], touchedRecords: 1 });
    expect(tx.opsAiAuditLog.update).toHaveBeenCalledWith({
      where: { id: 'aia_req_1' },
      data: { sanitizedPayload: { _aiGatewayRoute: route, _erased: 'erased-for-privacy' } },
    });
    expect(JSON.stringify(tx.opsAiAuditLog.update.mock.calls)).not.toContain('200 guests');
    expect(tx.opsAiApprovalRecord.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['rec_1'] } } });
  });

  it('erases the conforme reminder drafts written for the client too, not only triage advice', async () => {
    const draft: Draft = { id: 'draft_1', inquiryId: 'inq_1', subject: 'Your conforme', body: 'Hi Ana, a reminder to sign', createdAt: new Date('2026-11-01T00:00:00.000Z'), approval: { status: 'pending_human_approval', aiAuditLogId: 'aia_draft_1' } };
    const tx = transaction(
      [{ id: 'rec_1', aiAuditLogId: 'aia_req_1' }],
      [{ id: 'aia_req_1', sanitizedPayload: {} }, { id: 'aia_draft_1', sanitizedPayload: { body: 'Hi Ana' } }],
      [draft],
    );

    const result = await new AiInquiryRecords().eraseForInquiries(['inq_1'], tx as never);

    expect(result).toEqual({ surfaces: ['ai_triage', 'ai_client_message_drafts'], touchedRecords: 2 });
    expect(tx.opsConformeCommsDraft.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { inquiryId: { in: ['inq_1'] } } }));
    expect(tx.opsAiApprovalRecord.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['rec_1', 'draft_1'] } } });
    expect(JSON.stringify(tx.opsAiAuditLog.update.mock.calls)).not.toContain('Hi Ana');
  });

  it("gives the client a copy of P.R.I.S.M's triage advice and the messages it drafted for them", async () => {
    const draft: Draft = { id: 'draft_1', inquiryId: 'inq_1', subject: 'Your conforme', body: 'Hi Ana, a reminder to sign', createdAt: new Date('2026-11-01T00:00:00.000Z'), approval: { status: 'approved', aiAuditLogId: 'aia_draft_1' } };
    const tx = transaction(
      [{ id: 'rec_1', sourceDispatchId: 'inquiry-triage:inq_1:req_1', requestedAt: new Date('2026-10-01T00:00:00.000Z'), requestedBy: 'Maxine', reviewPayload: { inquiryId: 'inq_1', result: { fit: 'strong' } } }],
      [],
      [draft],
    );

    const sections = await new AiInquiryRecords().exportForInquiries(['inq_1'], tx as never);

    expect(sections).toEqual([
      { owner: 'platform-ops', surface: 'ai_inquiry_triage', records: [{ id: 'rec_1', inquiryId: 'inq_1', requestedAt: '2026-10-01T00:00:00.000Z', requestedBy: 'Maxine', advice: '{"fit":"strong"}' }] },
      { owner: 'platform-ops', surface: 'ai_client_message_drafts', records: [{ id: 'draft_1', inquiryId: 'inq_1', subject: 'Your conforme', body: 'Hi Ana, a reminder to sign', status: 'approved', createdAt: '2026-11-01T00:00:00.000Z' }] },
    ]);
    await expect(new AiInquiryRecords().exportForInquiries([], tx as never)).resolves.toEqual([]);
  });

  it('gives the client, and then erases, the "still reviewing" emails P.R.I.S.M suggested for their inquiry', async () => {
    const followUp = {
      id: 'sug_hold', aiAuditLogId: 'aia_hold', sourceDispatchId: 'stage-target:inquiry-reply:inq_1', requestedAt: new Date('2026-12-05T02:00:00.000Z'), status: 'approved',
      proposedActions: [{ kind: 'tell_client_still_reviewing', inquiryId: 'inq_1', clientName: 'Ana Cruz', eventName: 'Cruz Corp launch', replyBy: '2026-12-06T02:00:00.000Z' }],
    };
    const exported = await new AiInquiryRecords().exportForInquiries(['inq_1'], transaction([], [], [], [followUp]) as never);
    expect(exported).toEqual([{ owner: 'platform-ops', surface: 'ai_inquiry_follow_ups', records: [{
      id: 'sug_hold', inquiryId: 'inq_1', requestedAt: '2026-12-05T02:00:00.000Z', status: 'approved',
      email: 'Thank you for your inquiry for Cruz Corp launch. PMCM is still reviewing it and will reply by Sunday, December 6 at 10:00 AM.',
    }] }]);

    const tx = transaction([], [{ id: 'aia_hold', sanitizedPayload: { sourceKey: 'stage-target:inquiry-reply:inq_1' } }], [], [followUp]);
    const erased = await new AiInquiryRecords().eraseForInquiries(['inq_1'], tx as never);
    expect(erased).toEqual({ surfaces: ['ai_inquiry_follow_ups'], touchedRecords: 1 });
    expect(tx.opsAiApprovalRecord.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { sourceDispatchId: { in: ['stage-target:inquiry-reply:inq_1'] } } }));
    expect(tx.opsAiApprovalRecord.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['sug_hold'] } } });
  });
});
