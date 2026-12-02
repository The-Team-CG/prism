import type { Prisma } from '@prisma/client';

const RANK = {
  sent: 1, delivery_delayed: 2, delivered: 3, opened: 4, clicked: 5,
  suppressed: 6, failed: 6, bounced: 6, complained: 7,
} as const;

export type EmailOutcome = keyof typeof RANK;

export const isEmailOutcome = (value: string): value is EmailOutcome => Object.prototype.hasOwnProperty.call(RANK, value);

export function emailOutcomesBefore(outcome: EmailOutcome): EmailOutcome[] {
  return (Object.keys(RANK) as EmailOutcome[]).filter((candidate) => RANK[candidate] < RANK[outcome]);
}

export function emailOutcomeAdvanceWhere(receipt: string, outcome: EmailOutcome): Prisma.OpsNotificationDeliveryWhereInput {
  return { providerReceipt: receipt, notification: { channel: 'email' }, OR: [{ providerOutcome: null }, { providerOutcome: { in: emailOutcomesBefore(outcome) } }] };
}
