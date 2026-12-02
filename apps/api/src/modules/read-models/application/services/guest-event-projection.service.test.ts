import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestEventProjectionService } from './guest-event-projection.service';

describe('GuestEventProjectionService', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-02T05:30:00Z')); });
  afterEach(() => { vi.useRealTimers(); });

  it('selects only access-code candidate fields and scopes ordinary lookup to active events', async () => {
    const findMany = vi.fn(async () => []);
    const service = new GuestEventProjectionService({ opsEvent: { findMany } } as never);

    await service.listGuestAccessCandidates(false);

    expect(findMany).toHaveBeenCalledWith({
      where: { archived: false },
      select: { id: true, eventName: true, eventDate: true, actualEndedAt: true, updatedAt: true, archived: true },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
    });
  });

  it('keeps the guest pass event projection within lifecycle-owned fields', async () => {
    const findUnique = vi.fn(async () => null);
    const service = new GuestEventProjectionService({ opsEvent: { findUnique } } as never);

    await service.findGuestEvent('evt_1');

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'evt_1' },
      select: {
        id: true,
        eventName: true,
        eventDate: true,
        status: true,
        archived: true,
        actualEndedAt: true,
        walkInPolicy: true,
        walkInThreshold: true,
        clientName: true,
        readiness: true,
        floorPlanStatus: true,
        floorPlanId: true,
        updatedAt: true,
        proposalClientStatus: true,
        proposalReviewedAt: true,
        // Guests may see where and when to arrive, from the latest briefing only; no budget or notes.
        briefings: {
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { venue: true, confirmedStartTime: true, submittedAt: true },
        },
      },
    });
  });

  it('exposes arrival facts only for the briefing behind an approved proposal', async () => {
    const reviewedAt = new Date('2026-09-01T00:00:00.000Z');
    const briefing = { venue: 'Grand Ballroom', confirmedStartTime: '18:30', submittedAt: new Date('2026-08-20T00:00:00.000Z') };
    const project = async (event: Record<string, unknown>) => {
      const findUnique = vi.fn(async () => ({ id: 'evt_1', status: 'live', archived: false, actualEndedAt: null, proposalClientStatus: 'approved', proposalReviewedAt: reviewedAt, briefings: [briefing], ...event }));
      const lobby = vi.fn(async () => null);
      return new GuestEventProjectionService({ opsEvent: { findUnique }, eventGameLobbySlug: { findUnique: lobby }, $queryRaw: vi.fn(async () => []) } as never).findGuestEvent('evt_1');
    };

    const approved = await project({});
    expect(approved?.confirmedArrival).toEqual({ venue: 'Grand Ballroom', confirmedStartTime: '18:30' });
    expect(approved).not.toHaveProperty('briefings');
    expect(approved).not.toHaveProperty('proposalClientStatus');
    expect(await project({ proposalClientStatus: 'pending', proposalReviewedAt: null })).not.toHaveProperty('confirmedArrival');
    expect(await project({ briefings: [{ ...briefing, submittedAt: new Date('2026-09-05T00:00:00.000Z') }] })).not.toHaveProperty('confirmedArrival');
  });

  it('carries the event games lobby while it is open, and not after the event ends', async () => {
    const project = (lobby: { lobbySlug: string } | null, event: Record<string, unknown> = {}) => new GuestEventProjectionService({
      opsEvent: { findUnique: vi.fn(async () => ({ id: 'evt_1', status: 'live', archived: false, actualEndedAt: null, proposalClientStatus: 'pending', proposalReviewedAt: null, briefings: [], ...event })) },
      eventGameLobbySlug: { findUnique: vi.fn(async () => lobby) },
      $queryRaw: vi.fn(async () => []),
    } as never).findGuestEvent('evt_1');

    expect((await project({ lobbySlug: 'lobby_abc' }))?.gamesLobbySlug).toBe('lobby_abc');
    expect(await project(null)).not.toHaveProperty('gamesLobbySlug');
    expect(await project({ lobbySlug: 'lobby_abc' }, { actualEndedAt: new Date('2026-11-12T15:00:00Z') })).not.toHaveProperty('gamesLobbySlug');
  });

  it('gives guests the programme without staff roles, skipped segments left out, and what is on now', async () => {
    const segment = (id: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({
      id, dayId: 'day_1', sequence: 1, title: id, plannedStartAt: new Date(start), plannedEndAt: new Date(end), ownerRole: 'Stage Director', location: 'Ballroom',
      status: 'planned', actualStartedAt: null, actualEndedAt: null, ...extra,
    });
    const findMany = vi.fn(async () => [{ id: 'day_1', eventId: 'evt_1', dayDate: new Date('2026-12-02T00:00:00Z'), label: 'Main', status: 'active', segments: [
      segment('Lunch', '2026-12-02T05:00:00Z', '2026-12-02T06:00:00Z', { status: 'active' }),
      segment('Raffle', '2026-12-02T06:00:00Z', '2026-12-02T06:15:00Z', { status: 'skipped' }),
      segment('Awards', '2026-12-02T06:15:00Z', '2026-12-02T07:00:00Z'),
    ] }]);
    const service = new GuestEventProjectionService({ opsEventScheduleDay: { findMany } } as never);

    const programme = await service.findGuestProgramme('evt_1', new Date('2026-12-02T05:30:00Z'));

    expect(programme.segments.map((item) => item.title)).toEqual(['Lunch', 'Awards']);
    expect(programme.segments[0]).toEqual({ id: 'Lunch', title: 'Lunch', plannedStartAt: '2026-12-02T05:00:00.000Z', plannedEndAt: '2026-12-02T06:00:00.000Z', location: 'Ballroom', status: 'active' });
    expect(programme.timer).toMatchObject({ status: 'active', segmentId: 'Lunch', secondsRemaining: 1800 });
  });

  it('bounds coordinator workspace event and floorplan projection queries', async () => {
    const findMany = vi.fn(async () => []);
    const service = new GuestEventProjectionService({ opsEvent: { findMany } } as never);

    await expect(service.listCoordinatorWorkspaceEvents(['evt_1', 'evt_2'])).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { in: ['evt_1', 'evt_2'] } },
      select: {
        id: true,
        inquiryId: true,
        clientName: true,
        eventName: true,
        eventDate: true,
        status: true,
        clientPortalStatus: true,
        readiness: true,
        archived: true,
        floorPlanStatus: true,
        floorPlanId: true,
        briefings: {
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { venue: true },
        },
      },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
      take: 2,
    });

    findMany.mockClear();
    await expect(service.listCoordinatorWorkspaceEvents([])).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });
});
