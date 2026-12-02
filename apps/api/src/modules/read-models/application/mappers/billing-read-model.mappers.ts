import { isPrismEventDateConfirmed, prismAutomaticFreezeAt, type PrismEvent } from '@prism/types';
import type { OpsEvent, OpsFloorPlanDraft } from '@prisma/client';
import { mapOnboardingFloorPlanDraft } from '@prism/contexts/event-lifecycle';
import { guestAccessCode } from '@prism/contexts/operations';

type EventWithDrafts = OpsEvent & { floorPlanDrafts?: OpsFloorPlanDraft[]; briefings?: Array<{ venue: string }> };

function isoDate(value: Date) {
  return value.toISOString().slice(0, 10);
}

function timestamp(value: Date) {
  return value.toISOString();
}

/**
 * When the client's change requests close. A freeze records its own deadline; an open event closes at its automatic
 * freeze, five days before event day. A cancelled event or one whose date is still to be confirmed has no cutoff.
 */
function changeCutoff(event: Pick<OpsEvent, 'freezeStatus' | 'freezeDeadlineAt' | 'eventDate' | 'status'>): Date | null {
  if (event.freezeStatus === 'frozen') return event.freezeDeadlineAt;
  if (event.status === 'cancelled' || !isPrismEventDateConfirmed(event)) return null;
  return prismAutomaticFreezeAt(event.eventDate);
}

export function mapBillingEvent(event: EventWithDrafts) {
  const floorPlanDrafts = event.floorPlanDrafts ?? [];
  const activeDraft =
    floorPlanDrafts.find((draft) => draft.isActive) ??
    floorPlanDrafts.find((draft) => draft.floorPlanId === event.floorPlanId);

  return {
    id: event.id,
    inquiryId: event.inquiryId,
    clientName: event.clientName,
    eventName: event.eventName,
    eventDate: isoDate(event.eventDate),
    venue: event.briefings?.[0]?.venue,
    eventType: event.eventType,
    coverObjectId: event.coverObjectId,
    walkInPolicy: event.walkInPolicy as 'closed' | 'open' | 'threshold',
    walkInThreshold: event.walkInThreshold,
    status: event.status,
    clientPortalStatus: event.clientPortalStatus as 'locked' | 'limited' | 'unlocked',
    clientEventDayViewEnabled: event.clientEventDayViewEnabled,
    disabledModules: event.disabledModules as PrismEvent['disabledModules'],
    proposalClientStatus: event.proposalClientStatus,
    // The client's own decision history and change cutoff: how many change requests are used, when they last
    // decided, and when changes close. PMCM's freeze reason and exceptions stay out.
    proposalRevisionCount: event.proposalRevisionCount,
    proposalReviewedAt: event.proposalReviewedAt?.toISOString() ?? null,
    freezeStatus: event.freezeStatus,
    freezeDeadlineAt: changeCutoff(event)?.toISOString() ?? null,
    readiness: event.readiness,
    // When PMCM recorded the end of the event: it opens the client's Closeout & feedback (rating and testimonial).
    actualEndedAt: event.actualEndedAt?.toISOString() ?? null,
    archived: event.archived,
    floorPlanStatus: event.floorPlanStatus,
    floorPlanId: event.floorPlanId,
    guestAccessCode: guestAccessCode(event),
    activeFloorPlanDraftId: activeDraft?.id,
    floorPlanDrafts: floorPlanDrafts.map(mapOnboardingFloorPlanDraft),
  };
}
