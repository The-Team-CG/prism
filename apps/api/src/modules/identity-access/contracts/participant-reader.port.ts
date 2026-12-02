import type { Prisma } from '@prisma/client';
import type { ResolvedEventOpsActor } from '@prism/kernel/access-control';

export const PARTICIPANT_READER = Symbol.for('prism.identityAccess.participantReader');

export interface ParticipantReader {
  resolveForEvent(actorId: string, eventId: string, db?: Prisma.TransactionClient): Promise<ResolvedEventOpsActor>;
  listEligibleForEvent(eventId: string, requester: ResolvedEventOpsActor): Promise<Array<{ id: string; name: string; email: string; role: string }>>;
  listPmcmAdmins(db?: Prisma.TransactionClient): Promise<ResolvedEventOpsActor[]>;
  readableEventIds(actorId: string, eventIds: string[]): Promise<Set<string>>;
  displayNames(actorIds: string[], db?: Prisma.TransactionClient): Promise<Map<string, string>>;
}
