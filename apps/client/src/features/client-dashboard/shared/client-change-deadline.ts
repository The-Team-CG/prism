import { daysUntil, manilaCalendarKey } from "@prism/ui/format-date";
import type { PrismEvent } from "@prism/types";

export const CHANGE_DEADLINE_WARNING_DAYS = 14;

export type ClientChangeDeadline =
  | { kind: "open"; deadlineAt: string; daysLeft: number; soon: boolean }
  | { kind: "closed" };

export function clientChangeDeadline(
  event: Pick<PrismEvent, "freezeStatus" | "freezeDeadlineAt" | "archived">,
  todayKey: string,
): ClientChangeDeadline | null {
  if (event.archived) return null;
  if (event.freezeStatus === "frozen") return { kind: "closed" };
  if (!event.freezeDeadlineAt) return null;
  const daysLeft = daysUntil(manilaCalendarKey(event.freezeDeadlineAt), todayKey);
  if (daysLeft === null) return null;
  if (daysLeft < 0) return { kind: "closed" };
  return { kind: "open", deadlineAt: event.freezeDeadlineAt, daysLeft, soon: daysLeft <= CHANGE_DEADLINE_WARNING_DAYS };
}
