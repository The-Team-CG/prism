import type { GuestRosterRsvp } from "./schemas/operations-guest-inputs.js";

export interface PrismFloorplanSeatingGuest {
  id: string;
  name: string;
  group: string | null;
  rsvp: GuestRosterRsvp;
  dietary: string | null;
}

export interface PrismFloorplanSupplier {
  id: string;
  name: string;
  kind: string;
}

export type SceneSaveState = "saved" | "saving" | "failed" | "conflict";

export interface PrismPlanSheetDetails {
  planName: string;
  eventName?: string;
  eventDate?: string;
  venue?: string;
  status?: string;
  approvedAt?: string;
  issuedAt?: string;
}
