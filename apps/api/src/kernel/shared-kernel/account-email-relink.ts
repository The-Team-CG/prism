import type { Prisma } from '@prisma/client';

export type AccountEmailRelink = {
  userId: string;
  role: string;
  previousEmail: string;
  newEmail: string;
};

export interface AccountEmailRelinker {
  relinkAccountEmail(input: AccountEmailRelink, transaction: Prisma.TransactionClient): Promise<{ surfaces: string[]; touchedRecords: number }>;
}
