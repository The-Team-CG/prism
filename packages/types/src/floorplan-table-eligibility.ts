import type { TableAssignmentIneligibleReason } from "./schemas/floorplan-inputs.js";
import type { PrismEventPrivacy } from "./schemas/event-lifecycle-inputs.js";
export { tableAssignmentIneligibleReasonSchema, type TableAssignmentIneligibleReason } from "./schemas/floorplan-inputs.js";

export const SEATING_LIST_MAX_GUESTS = 200;

export function seatingUnavailableReason(
  pax: number | undefined | null,
  eventPrivacy: PrismEventPrivacy | undefined,
): "event-public" | "event-too-large" | null {
  if (eventPrivacy !== "private") return "event-public";
  return pax && pax >= SEATING_LIST_MAX_GUESTS ? "event-too-large" : null;
}

export function isSeatingListAvailable(pax: number | undefined | null, eventPrivacy: PrismEventPrivacy | undefined): boolean {
  return seatingUnavailableReason(pax, eventPrivacy) === null;
}

export type TableAssignmentEligibility =
  | { eligible: true }
  | { eligible: false; reason: TableAssignmentIneligibleReason };

export interface TableEligibilityObject {
  id: string;
  kind: string;
  category?: string;
  seats?: number;
  hidden?: boolean;
  assignedGuestIds?: string[];
}

export interface TableEligibilityGuest {
  id: string;
  rsvp?: string;
}

export interface TableAssignmentRejection {
  guestId: string;
  objectId: string;
  reason: TableAssignmentIneligibleReason;
}

export interface SeatingEvent {
  pax?: number | null;
  eventPrivacy?: PrismEventPrivacy;
}

export function evaluateTableAssignment(input: {
  objects: readonly TableEligibilityObject[];
  guests: readonly TableEligibilityGuest[];
  guestId: string;
  objectId: string;
  event?: SeatingEvent;
}): TableAssignmentEligibility {
  if (input.event) {
    const unavailable = seatingUnavailableReason(input.event.pax, input.event.eventPrivacy);
    if (unavailable) return refuse(unavailable);
  }
  const guest = input.guests.find((g) => g.id === input.guestId);
  if (!guest) return refuse("unknown-guest");
  if (guest.rsvp === "declined") return refuse("guest-declined");

  const target = input.objects.find((o) => o.id === input.objectId);
  if (!target || !isSeatingTable(target)) return refuse("not-a-table");
  if (target.hidden) return refuse("table-hidden");
  if (seatedElsewhereCount(target, input.guestId) >= (target.seats ?? 0)) return refuse("table-full");

  return { eligible: true };
}

function refuse(reason: TableAssignmentIneligibleReason): TableAssignmentEligibility {
  return { eligible: false, reason };
}

function isSeatingTable(target: TableEligibilityObject): boolean {
  return (
    target.category === "furniture" &&
    (target.kind === "rect" || target.kind === "ellipse") &&
    (target.seats ?? 0) > 0
  );
}

function seatedElsewhereCount(target: TableEligibilityObject, guestId: string): number {
  return (target.assignedGuestIds ?? []).filter((gid) => gid !== guestId).length;
}

export function findTableAssignmentRejection(
  objects: readonly TableEligibilityObject[],
  guests: readonly TableEligibilityGuest[],
): TableAssignmentRejection | null {
  for (const object of objects) {
    for (const guestId of object.assignedGuestIds ?? []) {
      const eligibility = evaluateTableAssignment({ objects, guests, guestId, objectId: object.id });
      if (!eligibility.eligible) return { guestId, objectId: object.id, reason: eligibility.reason };
      if (isSeatedAtAnotherTable(objects, object.id, guestId)) {
        return { guestId, objectId: object.id, reason: "guest-already-seated" };
      }
    }
  }
  return null;
}

function isSeatedAtAnotherTable(objects: readonly TableEligibilityObject[], objectId: string, guestId: string): boolean {
  return objects.some((other) => other.id !== objectId && (other.assignedGuestIds ?? []).includes(guestId));
}

export function newTableAssignments(
  previous: readonly TableEligibilityObject[],
  next: readonly TableEligibilityObject[],
): Array<{ guestId: string; objectId: string }> {
  const before = new Set(previous.flatMap((object) => (object.assignedGuestIds ?? []).map((guestId) => object.id + "|" + guestId)));
  return next.flatMap((object) =>
    (object.assignedGuestIds ?? [])
      .filter((guestId) => !before.has(object.id + "|" + guestId))
      .map((guestId) => ({ guestId, objectId: object.id })),
  );
}
