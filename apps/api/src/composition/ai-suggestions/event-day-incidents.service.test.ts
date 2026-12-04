import { describe, expect, it, vi } from 'vitest';
import { lateSupplierContact } from '@prism/types';
import { INCIDENT_FEATURE } from './ai-suggestion.service';
import { memoryStore } from './ai-suggestions.test-support';
import { EventDayIncidentsService, PRISM_ACTOR } from './event-day-incidents.service';

const now = new Date('2026-12-05T05:40:00.000Z');
const booking = {
  requestId: 'qr_luma', eventId: 'evt_1', eventName: 'Ocampo Group Launch', supplierName: 'LumaPro', category: 'Lights and Sound',
  ingressAt: new Date('2026-12-05T05:00:00.000Z'), lateSince: new Date('2026-12-05T05:30:00.000Z'), contactName: 'Rosa Mendoza', phone: '+63 917 555 0142',
};

function setup(status: { eventDayStatus: string; eventDayStatusAt: Date | null } = { eventDayStatus: 'late', eventDayStatusAt: null }) {
  const store = memoryStore();
  const reads = {
    findLateSupplierBookings: vi.fn(async () => [booking]),
    findSupplierBookingStatus: vi.fn(async () => status),
    findEventCoordinatorContacts: vi.fn(async () => [{ name: 'Joy', email: 'joy@pmcm.test' }, { name: 'Rina', email: 'rina@pmcm.test' }]),
  };
  const liveOps = {
    requireEventDayParticipant: vi.fn(),
    createUrgentIssue: vi.fn(async () => ({ id: 'urg_new' })),
    createEventDayTask: vi.fn(async () => ({ id: 'task_1' })),
    updateUrgentIssue: vi.fn(async () => ({ id: 'urg_1' })),
    escalateUrgentIssue: vi.fn(async () => ({ id: 'urg_1' })),
  };
  const notifications = { write: vi.fn(async (_entry: Record<string, unknown>, _context?: unknown) => ({ id: 'n_1' })) };
  const service = new EventDayIncidentsService(store, reads as never, liveOps as never, notifications as never);
  return { service, store, reads, liveOps, notifications };
}

async function approvedWithIssue(store: ReturnType<typeof memoryStore>, service: EventDayIncidentsService) {
  await service.proposeForLateSuppliers(now);
  const [suggestion] = [...store.suggestions.values()];
  await store.recordDecision(suggestion.id, 'approved', 'Joy');
  await store.startRuns(suggestion, [], 'Joy');
  await store.claimStep(suggestion.id, 0);
  await store.finishStep(suggestion.id, 0, { status: 'done', resultRef: 'urg_1' });
  await store.scheduleCheckBack(suggestion.id, new Date(now.getTime() + 15 * 60_000));
  return suggestion.id;
}

describe('EventDayIncidentsService', () => {
  it('suggests what to do once per late supplier, with a 15-minute deadline, and alerts the event coordinators on Viber', async () => {
    const { service, store, reads, notifications } = setup();

    expect(await service.proposeForLateSuppliers(now)).toBe(1);
    expect(reads.findLateSupplierBookings).toHaveBeenCalledWith(expect.objectContaining({
      lateSince: new Date(now.getTime() - 6 * 60 * 60_000),
      missedBefore: new Date(now.getTime() - 15 * 60_000),
    }));
    expect(await service.proposeForLateSuppliers(now)).toBe(0);

    const [suggestion] = [...store.suggestions.values()];
    expect(suggestion).toMatchObject({
      featureName: INCIDENT_FEATURE, changeType: 'emergency', eventId: 'evt_1', expiresAt: new Date(now.getTime() + 15 * 60_000),
      proposedActions: [expect.objectContaining({ kind: 'log_urgent_issue' }), expect.objectContaining({ kind: 'ask_to_call_supplier' })],
    });
    expect(lateSupplierContact(suggestion.facts)).toEqual({ name: 'LumaPro', category: 'Lights and Sound', dueAt: '2026-12-05T05:00:00.000Z', contactName: 'Rosa Mendoza', phone: '+63 917 555 0142' });
    expect(notifications.write).toHaveBeenCalledTimes(2);
    expect(notifications.write.mock.calls.map(([entry]) => entry)).toContainEqual(expect.objectContaining({
      recipient: 'joy@pmcm.test', channel: 'viber',
      message: "LumaPro hasn't arrived at Ocampo Group Launch. They were due at 1:00 PM. Open P.R.I.S.M to decide what to do.",
    }));
  });

  it('closes the problem when the supplier has checked in by the check-back', async () => {
    const { service, store, liveOps } = setup({ eventDayStatus: 'arrived', eventDayStatusAt: new Date('2026-12-05T06:02:00.000Z') });
    const id = await approvedWithIssue(store, service);

    expect(await service.checkBack(new Date(now.getTime() + 14 * 60_000))).toBe(0);
    expect(await service.checkBack(new Date(now.getTime() + 15 * 60_000))).toBe(1);

    expect(liveOps.updateUrgentIssue).toHaveBeenCalledWith('evt_1', 'urg_1', { status: 'resolved', resolution: 'LumaPro checked in at 2:02 PM. Closed by P.R.I.S.M.' }, PRISM_ACTOR);
    expect(liveOps.escalateUrgentIssue).not.toHaveBeenCalled();
    expect(store.suggestions.get(id)?.verifiedOutcome).toBe('arrived');
    expect(await service.checkBack(new Date(now.getTime() + 30 * 60_000))).toBe(0);
  });

  it('escalates the problem to PMCM when the supplier still has not arrived', async () => {
    const { service, store, liveOps } = setup();
    const id = await approvedWithIssue(store, service);

    await service.checkBack(new Date(now.getTime() + 15 * 60_000));

    expect(liveOps.escalateUrgentIssue).toHaveBeenCalledWith('evt_1', 'urg_1', expect.objectContaining({ escalationLevel: 'pmcm' }), PRISM_ACTOR);
    expect(liveOps.updateUrgentIssue).not.toHaveBeenCalled();
    expect(store.suggestions.get(id)?.verifiedOutcome).toBe('escalated');
  });

  it('raises it to PMCM itself when nobody on site answers in time', async () => {
    const { service, store, liveOps } = setup();
    await service.proposeForLateSuppliers(now);

    expect(await service.escalateUnanswered(new Date(now.getTime() + 14 * 60_000))).toBe(0);
    expect(await service.escalateUnanswered(new Date(now.getTime() + 15 * 60_000))).toBe(1);

    expect(liveOps.createUrgentIssue).toHaveBeenCalledWith('evt_1', expect.objectContaining({ title: "LumaPro hasn't arrived" }), PRISM_ACTOR);
    expect(liveOps.escalateUrgentIssue).toHaveBeenCalledWith('evt_1', 'urg_new', expect.objectContaining({ escalationLevel: 'pmcm' }), PRISM_ACTOR);
    expect([...store.suggestions.values()][0]).toMatchObject({ status: 'expired', verifiedOutcome: 'escalated_unanswered' });
  });
});
