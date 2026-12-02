import { Injectable } from '@nestjs/common';
import { PrismaService } from '@prism/kernel/database';
import { findFloorPlanDraftsByEvent, withFloorPlanDrafts } from '@prism/contexts/floorplan/event-drafts';
import type { PrismGuestProgramme } from '@prism/types';
import type { GuestEventProjectionReader } from '../../contracts/ports/guest-event-projection.port';
import { deriveLiveOpsTimer, mapScheduleDay } from '../mappers/schedule-read-model.mappers';
import { isEventGameLobbyClosed } from '../../event-scope';

const MAX_GUEST_EVENT_FLOORPLAN_DRAFTS = 100;
const MAX_COORDINATOR_WORKSPACE_DRAFTS = 100;
const MAX_GUEST_PROGRAMME_DAYS = 14;
const MAX_GUEST_PROGRAMME_SEGMENTS = 200;

/**
 * Guests only see arrival facts PMCM has agreed to: the briefing the client's approved proposal was built on.
 * A briefing resubmitted after that approval is unconfirmed until the proposal is approved again.
 */
function confirmedArrivalFrom(
  proposalClientStatus: string,
  proposalReviewedAt: Date | null,
  briefing?: { venue: string; confirmedStartTime: string | null; submittedAt: Date },
) {
  if (proposalClientStatus !== 'approved' || !proposalReviewedAt || !briefing) return undefined;
  if (briefing.submittedAt > proposalReviewedAt) return undefined;
  return { venue: briefing.venue, confirmedStartTime: briefing.confirmedStartTime };
}

@Injectable()
export class GuestEventProjectionService implements GuestEventProjectionReader {
  constructor(private readonly prisma: PrismaService) {}

  listGuestAccessCandidates(includeArchived: boolean) {
    // QUERY_AUDIT_ALLOW_UNBOUNDED: access codes derive from event name and ID, so candidates must cover the full active event set.
    return this.prisma.opsEvent.findMany({
      where: includeArchived ? {} : { archived: false },
      select: { id: true, eventName: true, eventDate: true, actualEndedAt: true, updatedAt: true, archived: true },
      orderBy: [{ eventDate: 'asc' }, { id: 'asc' }],
    });
  }

  async findGuestEvent(eventId: string) {
    const event = await this.prisma.opsEvent.findUnique({
      where: { id: eventId },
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
        briefings: {
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { venue: true, confirmedStartTime: true, submittedAt: true },
        },
      },
    });
    if (!event) return null;
    const { proposalClientStatus, proposalReviewedAt, briefings, ...guestEvent } = event;
    const [drafts, lobby] = await Promise.all([
      findFloorPlanDraftsByEvent(this.prisma, [eventId], { perEventLimit: MAX_GUEST_EVENT_FLOORPLAN_DRAFTS }),
      this.prisma.eventGameLobbySlug.findUnique({ where: { eventId }, select: { lobbySlug: true } }),
    ]);
    const confirmedArrival = confirmedArrivalFrom(proposalClientStatus, proposalReviewedAt, briefings[0]);
    return {
      ...guestEvent,
      ...(confirmedArrival ? { confirmedArrival } : {}),
      // The lobby is offered only while it is open, the same rule the lobby itself applies.
      ...(lobby && !isEventGameLobbyClosed(guestEvent) ? { gamesLobbySlug: lobby.lobbySlug } : {}),
      floorPlanDrafts: (drafts.get(eventId) ?? []).map(({ id, floorPlanId, isActive }) => ({ id, floorPlanId, isActive })),
    };
  }

  async listCoordinatorWorkspaceEvents(eventIds: readonly string[]) {
    if (eventIds.length === 0) return [];
    const events = await this.prisma.opsEvent.findMany({
      where: { id: { in: [...eventIds] } },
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
      take: eventIds.length,
    });
    const drafts = await findFloorPlanDraftsByEvent(this.prisma, events.map(({ id }) => id), { perEventLimit: MAX_COORDINATOR_WORKSPACE_DRAFTS });
    return withFloorPlanDrafts(events, drafts);
  }

  async findGuestProgramme(eventId: string, now: Date): Promise<PrismGuestProgramme> {
    const days = (await this.prisma.opsEventScheduleDay.findMany({
      where: { eventId },
      include: { segments: { orderBy: [{ sequence: 'asc' }, { id: 'asc' }], take: MAX_GUEST_PROGRAMME_SEGMENTS } },
      orderBy: [{ dayDate: 'asc' }, { id: 'asc' }],
      take: MAX_GUEST_PROGRAMME_DAYS,
    })).map(mapScheduleDay);
    const timer = deriveLiveOpsTimer({ eventId, authored: days.length > 0, days, serverTime: now.toISOString() }, now);
    const segments = days.flatMap((day) => day.segments)
      .filter((segment) => segment.status !== 'skipped')
      .sort((left, right) => left.plannedStartAt.localeCompare(right.plannedStartAt))
      .map(({ id, title, plannedStartAt, plannedEndAt, location, status }) => ({ id, title, plannedStartAt, plannedEndAt, location, status }));
    return { segments, timer };
  }
}
