import type { OpsEvent, OpsFloorPlanDraft } from '@prisma/client';
import type { PrismGuestProgramme } from '@prism/types';

export type GuestAccessEventCandidate = Pick<OpsEvent, 'id' | 'eventName' | 'eventDate' | 'actualEndedAt' | 'updatedAt' | 'archived'>;

export type GuestEventProjection = Pick<OpsEvent,
  'id' | 'eventName' | 'eventDate' | 'status' | 'archived' | 'actualEndedAt' |
  'walkInPolicy' | 'walkInThreshold' | 'clientName' | 'readiness' | 'floorPlanStatus' |
  'floorPlanId' | 'updatedAt'
> & {
  floorPlanDrafts: Array<Pick<OpsFloorPlanDraft, 'id' | 'floorPlanId' | 'isActive'>>;
  confirmedArrival?: { venue: string; confirmedStartTime: string | null };
  gamesLobbySlug?: string;
};

export type CoordinatorWorkspaceEventProjection = Pick<OpsEvent,
  'id' | 'inquiryId' | 'clientName' | 'eventName' | 'eventDate' | 'status' |
  'clientPortalStatus' | 'readiness' | 'archived' | 'floorPlanStatus' | 'floorPlanId'
> & {
  floorPlanDrafts: OpsFloorPlanDraft[];
  briefings: Array<{ venue: string }>;
};

export interface GuestEventProjectionReader {
  listGuestAccessCandidates(includeArchived: boolean): Promise<GuestAccessEventCandidate[]>;
  findGuestEvent(eventId: string): Promise<GuestEventProjection | null>;
  listCoordinatorWorkspaceEvents(eventIds: readonly string[]): Promise<CoordinatorWorkspaceEventProjection[]>;
  findGuestProgramme(eventId: string, now: Date): Promise<PrismGuestProgramme>;
}

export const GUEST_EVENT_PROJECTION_READER = Symbol('GUEST_EVENT_PROJECTION_READER');
