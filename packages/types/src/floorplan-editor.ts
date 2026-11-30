import type { GuestRosterRsvp } from "./schemas/operations-guest-inputs.js";

/** A guest the floor plan editor can seat: one eligible entry on the event's guest roster. */
export interface PrismFloorplanSeatingGuest {
  id: string;
  name: string;
  /** The roster's category, shown as the guest's group. */
  group: string | null;
  rsvp: GuestRosterRsvp;
  dietary: string | null;
}

/** A supplier booked on the event, which a supplier zone may name. */
export interface PrismFloorplanSupplier {
  id: string;
  name: string;
  kind: string;
}

/** Where the editor's autosave stands: a 409 conflict stops autosave until the plan is reloaded. */
export type SceneSaveState = "saved" | "saving" | "failed" | "conflict";

/**
 * What a floor plan sheet says beside the drawing: the plan and the event it is for, and where the plan stands. The
 * client preview, the printed plan and every download draw the same sheet from these details.
 */
export interface PrismPlanSheetDetails {
  planName: string;
  eventName?: string;
  /** An ISO date or date-time; the sheet shows its calendar day. */
  eventDate?: string;
  venue?: string;
  /** The draft's status, such as `approved` or `in_review`; other values print no status line. */
  status?: string;
  approvedAt?: string;
  /** The day the sheet is issued; the day it is drawn when unset. */
  issuedAt?: string;
}
