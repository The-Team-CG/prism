import { useSyncExternalStore } from "react";

export type PrismLens = "layout" | "seating" | "supplier-zones" | "sightlines" | "guest-flow";

export const isCheckLens = (lens: PrismLens): lens is "sightlines" | "guest-flow" => lens === "sightlines" || lens === "guest-flow";

let current: PrismLens = "layout";
const listeners = new Set<() => void>();

export const prismLens = {
  get: (): PrismLens => current,
  set(lens: PrismLens) {
    if (lens === current) return;
    current = lens;
    for (const listener of [...listeners]) listener();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export const usePrismLens = () => useSyncExternalStore(prismLens.subscribe, prismLens.get, prismLens.get);

export type TableFill = "empty" | "part" | "full";

export function tableFill(seats: number, seated: number): TableFill {
  if (seated <= 0) return "empty";
  return seated >= seats ? "full" : "part";
}
