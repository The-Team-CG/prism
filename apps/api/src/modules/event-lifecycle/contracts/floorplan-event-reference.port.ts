import type { PrismTransactionContext } from '@prism/kernel/shared-kernel';

export type FloorplanEventReference = {
  eventId: string;
  eventName: string;
  clientName: string;
  clientPortalStatus: string;
  archived: boolean;
  freezeStatus: string;
  floorPlanStatus: string;
  readiness: string;
  primaryClientEmail: string | null;
  conformeSigned: boolean;
  ocularVisitStatus: string | null;
  eventPrivacy: 'private' | 'public';
};

export interface FloorplanEventReferenceReader {
  findFloorplanEvent(eventId: string, transaction?: PrismTransactionContext): Promise<FloorplanEventReference | null>;
}

export const FLOORPLAN_EVENT_REFERENCE_READER = Symbol('FLOORPLAN_EVENT_REFERENCE_READER');
