export const PRISM_BUSINESS_TIME_ZONE = "Asia/Manila";

export function prismCalendarDateKey(at: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PRISM_BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

export const PRISM_BUSINESS_UTC_OFFSET_HOURS = 8;

export function prismEventDayStart(eventDate: string | Date): Date {
  return new Date(new Date(eventDate).getTime() - PRISM_BUSINESS_UTC_OFFSET_HOURS * 60 * 60 * 1000);
}

export const PRISM_AUTO_FREEZE_DAYS_BEFORE_EVENT = 5;

export function prismAutomaticFreezeAt(eventDate: string | Date): Date {
  return new Date(prismEventDayStart(eventDate).getTime() - PRISM_AUTO_FREEZE_DAYS_BEFORE_EVENT * 24 * 60 * 60 * 1000);
}

export function isActiveCoordinatorAssignmentStatus(status: string | undefined | null): boolean {
  return status !== "cancelled" && status !== "replaced" && status !== "declined";
}

export function selectCoordinatorFocusEventId(events: ReadonlyArray<{ id: string; eventDate: string }>, todayKey: string): string | undefined {
  const byDate = [...events].sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  return (byDate.find((event) => event.eventDate.slice(0, 10) >= todayKey) ?? byDate[byDate.length - 1])?.id;
}

export function isWithinCoordinatorAttendanceWindow(eventDate: string, todayKey: string): boolean {
  const dayOffset = calendarDayNumber(todayKey) - calendarDayNumber(eventDate);
  return Number.isFinite(dayOffset) && Math.abs(dayOffset) <= 1;
}

export function hasEventDatePassed(eventDate: string, todayKey: string): boolean {
  const dayOffset = calendarDayNumber(todayKey) - calendarDayNumber(eventDate);
  return Number.isFinite(dayOffset) && dayOffset > 0;
}

export function calendarDayNumber(value: string): number {
  const key = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return Number.NaN;
  return Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))) / 86_400_000;
}
