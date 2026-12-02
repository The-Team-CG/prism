import type { Prisma } from '@prisma/client';

export const EMAIL_CHANGE_DELIVERY = Symbol('EMAIL_CHANGE_DELIVERY');
export const ACCOUNT_EMAIL_CHANGE_CLAIM = Symbol('ACCOUNT_EMAIL_CHANGE_CLAIM');

export const EMAIL_CHANGE_TTL_MS = 24 * 60 * 60 * 1000;

export interface EmailChangeDeliveryPort {
  sendConfirmation(input: { recipient: string; name: string; confirmUrl: string }): Promise<void>;
  sendNotice(input: { recipient: string; name: string; newEmail: string }): Promise<void>;
}

export type EmailChangeClaim =
  | { status: 'changed'; userId: string; role: string; previousEmail: string; newEmail: string }
  | { status: 'taken' };

export interface AccountEmailChangeClaim {
  claim(token: string, transaction: Prisma.TransactionClient): Promise<EmailChangeClaim>;
}
