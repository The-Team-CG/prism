import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ClientInquiriesService } from './client-inquiries.service';

const clientActor = { actorId: 'client-user', actorRole: 'client', actorName: 'Ana Reyes', actorEmail: ' Ana@Ayala.test ' };

const base = { eventDate: new Date('2027-03-01T00:00:00Z'), acceptedAt: null, declinedAt: null, declineReason: null, mergedInto: null, events: [] as Array<{ id: string }> };
const rows = [
  { ...base, id: 'inq_new', normalizedEmail: 'ana@ayala.test', eventName: 'Sales Kickoff', status: 'new', createdAt: new Date('2026-12-08T09:00:00Z') },
  { ...base, id: 'inq_ok', normalizedEmail: 'ana@ayala.test', eventName: 'Year End Party', status: 'accepted', createdAt: new Date('2026-11-01T09:00:00Z'), acceptedAt: new Date('2026-11-02T09:00:00Z'), events: [{ id: 'evt_1' }] },
  { ...base, id: 'inq_date', normalizedEmail: 'ana@ayala.test', eventName: 'Family Day', status: 'declined', createdAt: new Date('2026-10-01T09:00:00Z'), declinedAt: new Date('2026-10-02T09:00:00Z'), declineReason: 'Date Unavailable' },
  { ...base, id: 'inq_budget', normalizedEmail: 'ana@ayala.test', eventName: 'Gala', status: 'declined', createdAt: new Date('2026-09-01T09:00:00Z'), declinedAt: new Date('2026-09-02T09:00:00Z'), declineReason: 'Budget Too Low' },
  { ...base, id: 'inq_merged', normalizedEmail: 'ana@ayala.test', eventName: 'Sales Kickoff (duplicate)', status: 'new', createdAt: new Date('2026-12-08T09:05:00Z'), mergedInto: { id: 'merge_1' } },
  { ...base, id: 'inq_other', normalizedEmail: 'someone@else.test', eventName: 'Not Ana', status: 'new', createdAt: new Date('2026-12-07T09:00:00Z') },
];

function createService() {
  const findMany = vi.fn(async ({ where }: { where: { normalizedEmail: string; mergedInto: null } }) =>
    rows.filter((row) => row.normalizedEmail === where.normalizedEmail && (where.mergedInto === null ? row.mergedInto === null : true)));
  return new ClientInquiriesService({ opsInquiry: { findMany } } as never);
}

describe('ClientInquiriesService', () => {
  it("lists only the signed-in client's own inquiries, with PMCM's decision and the event once accepted", async () => {
    const { inquiries } = await createService().mine(clientActor as never);

    expect(inquiries.map((inquiry) => inquiry.id)).toEqual(['inq_new', 'inq_ok', 'inq_date', 'inq_budget']);
    expect(inquiries[0]).toEqual({ id: 'inq_new', eventName: 'Sales Kickoff', eventDate: '2027-03-01', sentAt: '2026-12-08T09:00:00.000Z', state: 'waiting', decidedAt: null, declineNote: null, eventId: null });
    expect(inquiries[1]).toMatchObject({ state: 'accepted', decidedAt: '2026-11-02T09:00:00.000Z', eventId: 'evt_1' });
    expect(inquiries[2]).toMatchObject({ state: 'not_accepted', declineNote: "We're not available on your requested date.", eventId: null });
    expect(inquiries[3]).toMatchObject({ state: 'not_accepted', declineNote: null });
  });

  it.each([
    ['PMCM', { ...clientActor, actorRole: 'pmcm-admin' }],
    ['a supplier', { ...clientActor, actorRole: 'supplier' }],
    ['a client session without an email', { ...clientActor, actorEmail: '  ' }],
  ])('refuses %s', async (_who, actor) => {
    await expect(createService().mine(actor as never)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
