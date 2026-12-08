import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { OpsUserRole } from '@prism/kernel/event-core';
import type { PrismClientInquiriesResponse, PrismClientInquiry, PrismClientInquiryState, PrismVerifiedEventActor } from '@prism/types';
import { disclosedDeclineReason } from '../../domain/client-message-templates';

const CLIENT_INQUIRY_LIMIT = 50;

type ClientInquiryRow = {
  id: string;
  eventName: string;
  eventDate: Date;
  createdAt: Date;
  status: string;
  acceptedAt: Date | null;
  declinedAt: Date | null;
  declineReason: string | null;
  events: Array<{ id: string }>;
};

export function clientInquiryState(status: string): PrismClientInquiryState {
  if (status === 'accepted') return 'accepted';
  if (status === 'declined') return 'not_accepted';
  return 'waiting';
}

function toClientInquiry(row: ClientInquiryRow): PrismClientInquiry {
  const state = clientInquiryState(row.status);
  const decidedAt = state === 'accepted' ? row.acceptedAt : state === 'not_accepted' ? row.declinedAt : null;
  return {
    id: row.id,
    eventName: row.eventName,
    eventDate: row.eventDate.toISOString().slice(0, 10),
    sentAt: row.createdAt.toISOString(),
    state,
    decidedAt: decidedAt?.toISOString() ?? null,
    declineNote: state === 'not_accepted' ? disclosedDeclineReason(row.declineReason) : null,
    eventId: state === 'accepted' ? row.events[0]?.id ?? null : null,
  };
}

@Injectable()
export class ClientInquiriesService {
  constructor(private readonly prisma: PrismaService) {}

  async mine(actor: PrismVerifiedEventActor): Promise<PrismClientInquiriesResponse> {
    const email = actor.actorEmail?.trim().toLowerCase();
    if (actor.actorRole !== OpsUserRole.Client || !actor.actorId?.trim() || !email) throw new ForbiddenException('A verified client account is required');
    const rows = await this.prisma.opsInquiry.findMany({
      where: { normalizedEmail: email, mergedInto: null },
      orderBy: { createdAt: 'desc' },
      take: CLIENT_INQUIRY_LIMIT,
      select: {
        id: true, eventName: true, eventDate: true, createdAt: true, status: true, acceptedAt: true, declinedAt: true, declineReason: true,
        events: { select: { id: true }, orderBy: { createdAt: 'asc' }, take: 1 },
      },
    });
    return { inquiries: rows.map(toClientInquiry) };
  }
}
