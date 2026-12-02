import { prismEventDayStart } from '@prism/types';

export const READINESS_REQUEST_DAYS_BEFORE_EVENT = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

export function readinessRequestDueAt(eventDate: Date): Date {
  return new Date(prismEventDayStart(eventDate).getTime() - READINESS_REQUEST_DAYS_BEFORE_EVENT * DAY_MS);
}

export function isReadinessRequestDue(eventDate: Date, now: Date): boolean {
  const dueAt = readinessRequestDueAt(eventDate).getTime();
  return now.getTime() >= dueAt && now.getTime() < prismEventDayStart(eventDate).getTime();
}
