import { PRISM_AUTO_FREEZE_DAYS_BEFORE_EVENT, isPrismEventDateConfirmed, prismAutomaticFreezeAt as automaticFreezeAt, prismEventDayStart } from '@prism/types';

export { automaticFreezeAt };

export const AUTO_FREEZE_DAYS_BEFORE_EVENT = PRISM_AUTO_FREEZE_DAYS_BEFORE_EVENT;

const DAY_MS = 24 * 60 * 60 * 1000;

export function isDueForAutomaticFreeze(
  event: { eventDate: Date; freezeStatus: string; archived: boolean; actualEndedAt: Date | null; status: string },
  now: Date,
): boolean {
  if (event.freezeStatus !== 'open' || event.archived || event.actualEndedAt) return false;
  if (event.status === 'cancelled' || !isPrismEventDateConfirmed(event)) return false;
  return now.getTime() >= automaticFreezeAt(event.eventDate).getTime() && now.getTime() < prismEventDayStart(event.eventDate).getTime() + DAY_MS;
}
