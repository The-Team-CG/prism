import { BadRequestException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

export async function consumeApprovedFreezeException(tx: Prisma.TransactionClient, eventId: string, exceptionId: string, consumption: { consumedByDecisionId?: string } = {}) {
  const consumed = await tx.opsEventFreezeException.updateMany({
    where: { id: exceptionId, eventId, status: 'approved', consumedAt: null },
    data: { consumedAt: new Date(), ...consumption },
  });
  if (consumed.count !== 1) throw new BadRequestException('Freeze exception is not an unused approval for this event');
  return { id: exceptionId };
}
