import type { Prisma } from '@prisma/client';

export async function readStoredConformeEvidence(prisma: Prisma.TransactionClient, eventId: string) {
  return prisma.opsStoredObject.findFirst({
    where: { eventId, usage: 'signed_conforme', lifecycleState: 'stored' },
    orderBy: [{ storedAt: 'desc' }, { id: 'asc' }],
    select: { id: true, usage: true, ownerRecordType: true, ownerRecordId: true, lifecycleState: true, deletedAt: true },
  });
}
