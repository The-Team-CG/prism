import type { Prisma } from '@prisma/client';

export function cancelOpenEmailChanges(tx: Prisma.TransactionClient, userId: string, now = new Date()) {
  return tx.opsEmailChangeRequest.updateMany({ where: { userId, consumedAt: null, cancelledAt: null }, data: { cancelledAt: now } });
}
