import { calendarDayNumber, prismCalendarDateKey } from "./coordinator-focus.js";

export const FILE_EXPIRY_WARNING_DAYS = 30;

export type StoredFileExpiryState = "valid" | "expiring" | "expired";

export function storedFileExpiryDay(expiresAt: string | Date): string {
  return prismCalendarDateKey(new Date(expiresAt));
}

export function storedFileExpiryState(expiresAt: string | Date, now: Date = new Date()): StoredFileExpiryState {
  const daysLeft = calendarDayNumber(storedFileExpiryDay(expiresAt)) - calendarDayNumber(prismCalendarDateKey(now));
  if (daysLeft < 0) return "expired";
  return daysLeft <= FILE_EXPIRY_WARNING_DAYS ? "expiring" : "valid";
}
