import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { COMMERCIAL_PRIVACY_REDACTOR, type CommercialPrivacyRedactor } from '@prism/contexts/commercial';
import { LIFECYCLE_PRIVACY_REDACTOR, type LifecyclePrivacyRedactor } from '@prism/contexts/event-lifecycle';
import { OPERATIONS_PRIVACY_REDACTOR, type OperationsPrivacyRedactor } from '@prism/contexts/operations';
import type { PlatformRetentionCandidate } from '@prism/contexts/read-models';
import { AiTriageRecordEraser } from '../ai-governance/ai-triage-record-eraser.service';
import { StorageObjectService } from '../storage/storage-object.service';

export type RetentionRedactionResult = { surfaces: string[]; touchedRecords: number };

@Injectable()
export class PrivacyRetentionExecutorService {
  constructor(
    @Inject(LIFECYCLE_PRIVACY_REDACTOR) private readonly lifecyclePrivacy: LifecyclePrivacyRedactor,
    @Inject(COMMERCIAL_PRIVACY_REDACTOR) private readonly commercialPrivacy: CommercialPrivacyRedactor,
    @Inject(OPERATIONS_PRIVACY_REDACTOR) private readonly operationsPrivacy: OperationsPrivacyRedactor,
    private readonly aiTriageRecords: AiTriageRecordEraser,
    private readonly storage: StorageObjectService,
  ) {}

  async redactCandidate(
    candidate: PlatformRetentionCandidate,
    reviewItemId: string,
    transaction: Prisma.TransactionClient,
  ): Promise<RetentionRedactionResult> {
    if (candidate.category === 'inquiry') {
      const redactedEmail = `redacted+retention_${reviewItemId}@privacy.local`;
      const lifecycle = await this.lifecyclePrivacy.redactClient(
        { email: candidate.subjectEmail.trim().toLowerCase(), redactedEmail, eventId: candidate.eventId },
        transaction,
      );
      const commercial = await this.commercialPrivacy.redactClientBilling(
        { eventIds: lifecycle.eventIds, redactedEmail },
        transaction,
      );
      const triage = await this.aiTriageRecords.eraseForInquiries(lifecycle.inquiryIds, transaction);
      return {
        surfaces: [...lifecycle.surfaces, ...commercial.surfaces, ...triage.surfaces],
        touchedRecords: lifecycle.touchedRecords + commercial.touchedRecords + triage.touchedRecords,
      };
    }
    const result = await this.operationsPrivacy.redactGuestRecord(
      { eventId: candidate.eventId, recordType: candidate.category, recordId: candidate.subjectId },
      transaction,
    );
    const erasedMedia = await this.storage.eraseGuestFeedbackMedia(result.storedObjectIds ?? [], transaction);
    return {
      surfaces: [...result.surfaces, ...(erasedMedia ? ['guest_feedback_media'] : [])],
      touchedRecords: result.touchedRecords + erasedMedia,
    };
  }
}
