import type { NotificationAction } from '@prism/types';

export const NOTIFICATION_DELIVERY = Symbol('NOTIFICATION_DELIVERY');

export type NotificationDeliveryResult =
  | { status: 'accepted'; receipt: string }
  | { status: 'retryable_failure'; reason?: string }
  | { status: 'permanent_failure'; reason: string }
  | { status: 'skipped'; reason: string };

export interface NotificationDeliveryPort {
  deliver(input: {
    idempotencyKey: string;
    channel: string;
    eventId: string | null;
    recipient: string;
    message: string;
    action?: NotificationAction;
  }): Promise<NotificationDeliveryResult>;
}
