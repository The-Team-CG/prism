import type { Prisma } from '@prisma/client';
import { dueAtBeforeEvent } from '../../domain/file-request-rules';

/**
 * A file asked for "N days before the event" stays N days before it when the event moves. Requests with a date PMCM
 * picked keep that date.
 */
export async function moveFileRequestDueDates(tx: Prisma.TransactionClient, eventId: string, eventDate: Date) {
  const requests = await tx.opsFileRequirement.findMany({ where: { eventId, dueOffsetDays: { not: null } }, select: { id: true, dueOffsetDays: true }, take: 200 });
  // QUERY_AUDIT_ALLOW_BOUNDED_LOOP: one event's dated requests.
  for (const request of requests) {
    await tx.opsFileRequirement.update({ where: { id: request.id }, data: { dueAt: dueAtBeforeEvent(eventDate, request.dueOffsetDays!) } });
  }
  return requests.length;
}
