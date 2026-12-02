import type { Prisma } from '@prisma/client';
import type { TableEligibilityGuest } from '@prism/types';

export const FLOORPLAN_SEATING_FACTS = Symbol.for('prism.readModels.floorplanSeatingFacts');

export type FloorplanSeatingGuest = TableEligibilityGuest & { name: string };

export interface FloorplanSeatingFactsReader {
  listSeatingGuests(eventId: string, db?: Prisma.TransactionClient): Promise<FloorplanSeatingGuest[]>;
  bookedSupplierIds(eventId: string, db?: Prisma.TransactionClient): Promise<Set<string>>;
}
