import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismPrivacyExportSection } from '@prism/types';
import { toPrismaJson } from '@prism/kernel/database';
import { INQUIRY_TRIAGE_FEATURE, INQUIRY_TRIAGE_KEY_PREFIX } from './inquiry-triage.service';

const ERASED_MARKER = 'erased-for-privacy';

function triageWhere(inquiryIds: readonly string[]) {
  return {
    featureName: INQUIRY_TRIAGE_FEATURE,
    OR: inquiryIds.map((inquiryId) => ({ sourceDispatchId: { startsWith: `${INQUIRY_TRIAGE_KEY_PREFIX}${inquiryId}:` } })),
  };
}

function inquiryIdOf(sourceDispatchId: string | null) {
  return sourceDispatchId?.slice(INQUIRY_TRIAGE_KEY_PREFIX.length).split(':')[0] ?? null;
}

@Injectable()
export class AiInquiryRecords {
  async exportForInquiries(inquiryIds: readonly string[], transaction: Prisma.TransactionClient): Promise<PrismPrivacyExportSection[]> {
    if (inquiryIds.length === 0) return [];
    const [triage, drafts] = await Promise.all([
      // QUERY_AUDIT_ALLOW_UNBOUNDED: an access export must include every AI record about these inquiries.
      transaction.opsAiApprovalRecord.findMany({
        where: triageWhere(inquiryIds),
        select: { id: true, sourceDispatchId: true, requestedAt: true, requestedBy: true, reviewPayload: true },
        orderBy: { requestedAt: 'asc' },
      }),
      // QUERY_AUDIT_ALLOW_UNBOUNDED: an access export must include every AI record about these inquiries.
      transaction.opsConformeCommsDraft.findMany({
        where: { inquiryId: { in: [...inquiryIds] } },
        select: { id: true, inquiryId: true, subject: true, body: true, createdAt: true, approval: { select: { status: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    const sections: PrismPrivacyExportSection[] = [
      {
        owner: 'platform-ops',
        surface: 'ai_inquiry_triage',
        records: triage.map((record) => ({
          id: record.id,
          inquiryId: inquiryIdOf(record.sourceDispatchId),
          requestedAt: record.requestedAt.toISOString(),
          requestedBy: record.requestedBy,
          advice: JSON.stringify((record.reviewPayload as { result?: unknown } | null)?.result ?? null),
        })),
      },
      {
        owner: 'platform-ops',
        surface: 'ai_client_message_drafts',
        records: drafts.map((draft) => ({
          id: draft.id,
          inquiryId: draft.inquiryId,
          subject: draft.subject,
          body: draft.body,
          status: draft.approval.status,
          createdAt: draft.createdAt.toISOString(),
        })),
      },
    ];
    return sections.filter((section) => section.records.length > 0);
  }

  async eraseForInquiries(
    inquiryIds: readonly string[],
    transaction: Prisma.TransactionClient,
  ): Promise<{ surfaces: string[]; touchedRecords: number }> {
    if (inquiryIds.length === 0) return { surfaces: [], touchedRecords: 0 };

    const [triage, drafts] = await Promise.all([
      // QUERY_AUDIT_ALLOW_UNBOUNDED: erasure must remove every triage record for these inquiries; a cap would leave personal data behind.
      transaction.opsAiApprovalRecord.findMany({ where: triageWhere(inquiryIds), select: { id: true, aiAuditLogId: true } }),
      // QUERY_AUDIT_ALLOW_UNBOUNDED: erasure must remove every drafted client message for these inquiries; a cap would leave personal data behind.
      transaction.opsConformeCommsDraft.findMany({ where: { inquiryId: { in: [...inquiryIds] } }, select: { id: true, approval: { select: { aiAuditLogId: true } } } }),
    ]);
    const records = [...triage, ...drafts.map((draft) => ({ id: draft.id, aiAuditLogId: draft.approval.aiAuditLogId }))];
    if (records.length === 0) return { surfaces: [], touchedRecords: 0 };

    const audits = await transaction.opsAiAuditLog.findMany({
      where: { id: { in: [...new Set(records.map((record) => record.aiAuditLogId))] } },
      select: { id: true, sanitizedPayload: true },
    });
    // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: covers exactly the matched records of the inquiries being erased: one update per audit log referenced by those approval records (the audits read above); each row needs its own sanitizedPayload update.
    for (const audit of audits) {
      const payload = audit.sanitizedPayload as Record<string, unknown> | null;
      const route = payload && typeof payload === 'object' ? payload._aiGatewayRoute : undefined;
      await transaction.opsAiAuditLog.update({
        where: { id: audit.id },
        data: { sanitizedPayload: toPrismaJson({ ...(route ? { _aiGatewayRoute: route } : {}), _erased: ERASED_MARKER }) },
      });
    }
    await transaction.opsAiApprovalRecord.deleteMany({ where: { id: { in: records.map((record) => record.id) } } });
    return {
      surfaces: [...(triage.length ? ['ai_triage'] : []), ...(drafts.length ? ['ai_client_message_drafts'] : [])],
      touchedRecords: records.length,
    };
  }
}
