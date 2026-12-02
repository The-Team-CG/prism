import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';

export const PLATFORM_RETENTION_READ_MODEL = Symbol('PLATFORM_RETENTION_READ_MODEL');

export const PLATFORM_RETENTION_SOURCE_CATEGORIES = ['inquiry', 'guest_check_in', 'guest_feedback'] as const;
export type PlatformRetentionSourceCategory = (typeof PLATFORM_RETENTION_SOURCE_CATEGORIES)[number];

export type PlatformRetentionCandidate = {
  category: PlatformRetentionSourceCategory;
  subjectId: string;
  eventId: string;
  subjectEmail: string;
  subjectName: string;
  anchorAt: Date;
};

export type PlatformRetentionCandidatePage = {
  candidates: PlatformRetentionCandidate[];
  nextEventCursor: string | null;
};

export interface PlatformRetentionReadModel {
  findRetentionCandidates(input: {
    category: PlatformRetentionSourceCategory;
    archivedBefore: Date;
    afterEventId?: string;
    eventTake: number;
  }): Promise<PlatformRetentionCandidatePage>;
  findRetentionCandidate(
    input: { category: PlatformRetentionSourceCategory; subjectId: string; eventId: string },
    transaction?: PrismTransactionContext,
  ): Promise<PlatformRetentionCandidate | null>;
}
