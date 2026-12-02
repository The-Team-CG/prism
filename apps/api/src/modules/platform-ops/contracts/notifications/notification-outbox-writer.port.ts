import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';
import type { NotificationAction, NotificationEventSection } from '@prism/types';

export function eventSectionAction(eventId: string, section: NotificationEventSection): NotificationAction {
  return { kind: 'event_section', eventId, section };
}

export type NotificationOutboxChannel = 'email' | 'viber' | 'in_app' | 'canva' | 'storage' | 'ai';

export interface NotificationOutboxWriteInput {
  eventId?: string;
  recipient: string;
  message: string;
  channel?: NotificationOutboxChannel;
  correlationId?: string;
  idempotencyKey?: string;
  action?: NotificationAction;
}

export interface NotificationOutboxWriter {
  write(input: NotificationOutboxWriteInput, context?: PrismTransactionContext): Promise<unknown>;
}

export type NotificationOutboxWriteOptions = Omit<NotificationOutboxWriteInput, 'eventId' | 'recipient' | 'message' | 'channel'>;

export function writeNotification(
  writer: NotificationOutboxWriter,
  eventId: string | undefined,
  recipient: string,
  message: string,
  channel?: NotificationOutboxChannel,
  options: NotificationOutboxWriteOptions = {},
  context?: PrismTransactionContext,
) {
  return writer.write({ eventId, recipient, message, channel, ...options }, context);
}
