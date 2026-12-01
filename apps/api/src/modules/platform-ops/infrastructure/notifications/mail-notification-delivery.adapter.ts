import { Inject, Injectable, Optional } from '@nestjs/common';
import { PRISM_PORTAL_URLS, type PrismPortalUrls } from '@prism/kernel/shared';
import { conversationNoticeUrl } from './conversation-notice-url';
import { ACCOUNT_CONTACT_READ_MODEL, type AccountContactReadModel } from '@prism/contexts/read-models/account-contacts';
import { NotificationChannel, OpsUserRole } from '@prism/kernel/event-core';
import { MAIL_TRANSPORT, mailBlocksFromText, type MailContent, type MailTransport } from '@prism/kernel/mail';
import type { NotificationAction } from '@prism/types';
import { resolveNotificationRecipients } from '../../application/notifications/notification-recipient-resolver';
import type { NotificationDeliveryPort, NotificationDeliveryResult } from '../../contracts/notifications/notification-delivery.port';
import { NotificationRecipientDeliveryService } from '../../application/notifications/notification-recipient-delivery.service';

const SUBJECT_MAX = 72;

/** The first sentence of a notice, and what follows it. */
function splitHeadline(message: string) {
  const boundary = /(?<=[.;!?])\s+/.exec(message);
  const headline = (boundary ? message.slice(0, boundary.index) : message).replace(/[.;]$/, '').trim();
  return { headline, rest: boundary ? message.slice(boundary.index + boundary[0].length) : '' };
}

/** The first sentence says what happened, so it becomes the subject instead of a generic "update". */
export function notificationSubject(message: string, eventName?: string) {
  const { headline } = splitHeadline(message);
  const short = headline.length > SUBJECT_MAX ? `${headline.slice(0, SUBJECT_MAX - 1).trimEnd()}…` : headline;
  const subject = short ? `P.R.I.S.M: ${short}` : "P.R.I.S.M update";
  return eventName && !headline.includes(eventName) ? `${subject} (${eventName})` : subject;
}

/** Where the email's button takes this reader: the conversation it is about, or their own portal's notifications. */
export function notificationLink(action: NotificationAction | undefined, role: string | null, portals: PrismPortalUrls | undefined) {
  const conversation = conversationNoticeUrl(action, portals);
  if (conversation) return { label: 'Open conversation', url: conversation };
  if (!portals) return undefined;
  if (role === OpsUserRole.Coordinator) return { label: 'Open P.R.I.S.M', url: `${portals.event}/coordinator` };
  const portal = role === OpsUserRole.PmcmAdmin ? portals.event : role === OpsUserRole.Client ? portals.client : role === OpsUserRole.Supplier ? portals.supplier : undefined;
  return portal ? { label: 'Open P.R.I.S.M', url: `${portal}/dashboard/notifications` } : undefined;
}

export function notificationContent(message: string, eventName: string | undefined, link: MailContent['action']): MailContent {
  const { headline, rest } = splitHeadline(message);
  return {
    preview: rest.trim() || headline,
    ...(eventName && !headline.includes(eventName) ? { context: eventName } : {}),
    heading: headline || 'An update from PMCM',
    body: mailBlocksFromText(rest),
    ...(link ? { action: link } : {}),
  };
}

/** Sends email outbox rows through the kernel mail transport. Other channels have no provider yet and fail permanently. */
@Injectable()
export class MailNotificationDeliveryAdapter implements NotificationDeliveryPort {
  constructor(
    @Inject(MAIL_TRANSPORT) private readonly mail: MailTransport,
    @Inject(ACCOUNT_CONTACT_READ_MODEL) private readonly contacts: AccountContactReadModel,
    private readonly recipients: NotificationRecipientDeliveryService,
    @Optional() @Inject(PRISM_PORTAL_URLS) private readonly portals?: PrismPortalUrls,
  ) {}

  async deliver(input: Parameters<NotificationDeliveryPort['deliver']>[0]): Promise<NotificationDeliveryResult> {
    if (input.channel !== NotificationChannel.Email) {
      return { status: 'permanent_failure', reason: `No ${input.channel} delivery provider` };
    }
    const eventName = input.eventId ? (await this.contacts.findEventNotificationContact(input.eventId))?.eventName : undefined;
    const subject = notificationSubject(input.message, eventName);
    return this.recipients.deliver(input.idempotencyKey, () => resolveNotificationRecipients(input.recipient, input.eventId, this.contacts), async (to) => {
      const link = notificationLink(input.action, await this.contacts.findApprovedRoleByEmail(to), this.portals);
      const result = await this.mail.send({ idempotencyKey: `${input.idempotencyKey}:${to}`, to, subject, content: notificationContent(input.message, eventName, link) });
      return result.status === 'permanent_failure' ? { status: 'permanent_failure', reason: 'Mail provider rejected this recipient' } : result;
    });
  }
}
