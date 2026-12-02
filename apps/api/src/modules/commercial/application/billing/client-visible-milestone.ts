import type { Prisma } from '@prisma/client';

export const CLIENT_VISIBLE_MILESTONE = {
  OR: [
    { statementId: null, supersededAt: null },
    { statement: { is: { sentAt: { not: null }, revisions: { none: { sentAt: { not: null } } } } } },
  ],
} satisfies Prisma.OpsPaymentMilestoneWhereInput;
