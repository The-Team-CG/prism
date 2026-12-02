"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PrismFloorplanSeatingGuest, PrismFloorplanSupplier, SceneSaveState } from "@prism/types";

export type PrismFloorplanContextValue = {
  readOnly: boolean;
  guests: readonly PrismFloorplanSeatingGuest[];
  suppliers: readonly PrismFloorplanSupplier[];
  seating: { allowed: boolean; reason: string | null };
  guestCount: number;
  saveState: SceneSaveState;
  saveMessage?: string | null;
  onRetrySave(): void;
  onReload(): void;
  presentation?: boolean;
};

const PrismFloorplanContext = createContext<PrismFloorplanContextValue | null>(null);

export function PrismFloorplanProvider({ value, children }: { value: PrismFloorplanContextValue; children: ReactNode }) {
  return <PrismFloorplanContext.Provider value={value}>{children}</PrismFloorplanContext.Provider>;
}

export function usePrismFloorplan(): PrismFloorplanContextValue {
  const value = useContext(PrismFloorplanContext);
  if (!value) throw new Error("usePrismFloorplan must be used inside PrismFloorplanEditor.");
  return value;
}
