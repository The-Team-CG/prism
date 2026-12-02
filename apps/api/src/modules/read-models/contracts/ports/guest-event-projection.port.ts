import type { OpsEvent, OpsFloorPlanDraft } from '@prisma/client';
import type { PrismGuestProgramme } from '@prism/types';

export type GuestAccessEventCandidate = Pick<OpsEvent, 'id' | 'eventName' | 'eventDate' | 'actualEndedAt' | 'updatedAt' | 'archived'>;

export type GuestEventProjection = Pick<OpsEvent,
  'id' | 'eventName' | 'eventDate' | 'status' | 'archived' | 'actualEndedAt' |
  'walkInPolicy' | 'walkInThreshold' | 'clientName' | 'readiness' | 'floorPlanStatus' |
  'floorPlanId' | 'updatedAt'
> & {
  floorPlanDrafts: Array<Pick<OpsFloorPlanDraft, 'id' | 'floorPlanId' | 'isActive'>>;
  /** Attendee-safe venue and start time, present only once the client approved PMCM's proposal for that briefing. */
  confirmedArrival?: { venue: string; confirmedStartTime: string | null };
  /** The event's games lobby, once PMCM has opened one, so the guest's Games tab leads straight to it. */
  gamesLobbySlug?: string;
};

export type CoordinatorWorkspaceEventProjection = Pick<OpsEvent,
  'id' | 'inquiryId' | 'clientName' | 'eventName' | 'eventDate' | 'status' |
  'clientPortalStatus' | 'readiness' | 'archived' | 'floorPlanStatus' | 'floorPlanId'
> & {
  floorPlanDrafts: OpsFloorPlanDraft[];
  briefings: Array<{ venue: string }>;
};

/** Read-only Lifecycle/Floorplan composition used by Operations event screens. */
export interface GuestEventProjectionReader {
  listGuestAccessCandidates(includeArchived: boolean): Promise<GuestAccessEventCandidate[]>;
  findGuestEvent(eventId: string): Promise<GuestEventProjection | null>;
  listCoordinatorWorkspaceEvents(eventIds: readonly string[]): Promise<CoordinatorWorkspaceEventProjection[]>;
  /** The published programme as guests see it: titles, times, places and status, with what is on now. */
  findGuestProgramme(eventId: string, now: Date): Promise<PrismGuestProgramme>;
}

export const GUEST_EVENT_PROJECTION_READER = Symbol('GUEST_EVENT_PROJECTION_READER');
