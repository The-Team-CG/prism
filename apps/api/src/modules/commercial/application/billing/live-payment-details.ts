import type { Prisma } from '@prisma/client';
import type { PaymentMethod } from '@prism/types';
import { parseStoredMethods } from '../../domain/payment-details.policy';

const ROW_ID = 'pmcm';

export interface LivePaymentDetails {
  revision: number;
  methods: PaymentMethod[];
}

export async function readLivePaymentDetails(db: Pick<Prisma.TransactionClient, 'opsPmcmPaymentDetails'>): Promise<LivePaymentDetails> {
  const row = await db.opsPmcmPaymentDetails.findUnique({ where: { id: ROW_ID }, select: { methods: true, revision: true } });
  return { revision: row?.revision ?? 0, methods: parseStoredMethods(row?.methods).filter((method) => method.enabled) };
}
