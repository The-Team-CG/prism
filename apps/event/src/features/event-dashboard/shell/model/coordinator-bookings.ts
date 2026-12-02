import type { PrismCoordinator, PrismCoordinatorAssignment, PrismEvent } from "@prism/types";

const INACTIVE_ASSIGNMENT_STATUSES = ["cancelled", "replaced", "declined"];

export type CoordinatorBooking = { assignment: PrismCoordinatorAssignment; event: PrismEvent };

export type CoordinatorBookings = {
  upcoming: CoordinatorBooking[];
  past: CoordinatorBooking[];
};

function eventDay(event: PrismEvent) {
  return String(event.eventDate).slice(0, 10);
}

export function coordinatorBookingsByCoordinator(
  assignments: PrismCoordinatorAssignment[],
  events: PrismEvent[],
  today: string,
): Map<string, CoordinatorBookings> {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const byCoordinator = new Map<string, CoordinatorBookings>();
  for (const assignment of assignments) {
    const event = eventsById.get(assignment.eventId);
    if (!assignment.coordinatorId || !event || INACTIVE_ASSIGNMENT_STATUSES.includes(assignment.status)) continue;
    const bookings = byCoordinator.get(assignment.coordinatorId) ?? { upcoming: [], past: [] };
    const isUpcoming = !event.archived && eventDay(event) >= today;
    if (isUpcoming) bookings.upcoming.push({ assignment, event });
    else bookings.past.push({ assignment, event });
    byCoordinator.set(assignment.coordinatorId, bookings);
  }
  for (const bookings of byCoordinator.values()) {
    bookings.upcoming.sort((left, right) => eventDay(left.event).localeCompare(eventDay(right.event)));
    bookings.past.sort((left, right) => eventDay(right.event).localeCompare(eventDay(left.event)));
  }
  return byCoordinator;
}

export type CoordinatorAvailabilityState =
  | { kind: "upcoming"; next: CoordinatorBooking; more: number }
  | { kind: "past"; last: CoordinatorBooking }
  | { kind: "unassigned" }
  | { kind: "inactive" };

export function coordinatorAvailabilityState(coordinator: Pick<PrismCoordinator, "active">, bookings: CoordinatorBookings | undefined): CoordinatorAvailabilityState {
  if (!coordinator.active) return { kind: "inactive" };
  const next = bookings?.upcoming[0];
  if (next) return { kind: "upcoming", next, more: (bookings?.upcoming.length ?? 1) - 1 };
  const last = bookings?.past[0];
  if (last) return { kind: "past", last };
  return { kind: "unassigned" };
}

export const AVAILABILITY_DAYS = 14;

export type CoordinatorAvailabilityRow = {
  coordinator: PrismCoordinator;
  cells: Array<{ date: string; bookings: CoordinatorBooking[] }>;
  thisMonth: number;
};

function addDayKeys(start: string, count: number): string[] {
  const first = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: count }, (_, index) => new Date(first + index * 86_400_000).toISOString().slice(0, 10));
}

export function coordinatorAvailabilityGrid(
  coordinators: PrismCoordinator[],
  assignments: PrismCoordinatorAssignment[],
  events: PrismEvent[],
  today: string,
  days = AVAILABILITY_DAYS,
): { days: string[]; rows: CoordinatorAvailabilityRow[] } {
  const dayKeys = addDayKeys(today, days);
  const bookings = coordinatorBookingsByCoordinator(assignments, events, today);
  const month = today.slice(0, 7);
  const rows = coordinators.map((coordinator) => {
    const all = [...(bookings.get(coordinator.id)?.upcoming ?? []), ...(bookings.get(coordinator.id)?.past ?? [])];
    return {
      coordinator,
      cells: dayKeys.map((date) => ({ date, bookings: all.filter((booking) => eventDay(booking.event) === date) })),
      thisMonth: all.filter((booking) => eventDay(booking.event).slice(0, 7) === month).length,
    };
  });
  return { days: dayKeys, rows };
}
