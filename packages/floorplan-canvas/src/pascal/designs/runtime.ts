import type { BufferGeometry, Material } from "three";
import type { Recipe } from "@pascal-app/core/procedural-items";

export type DesignRuntime = {
  build(recipe: Recipe, parameters: Record<string, number>): Array<{ slot: string; geometry: BufferGeometry }>;
  material(ref: string, shading: string): Material;
};

let runtime: DesignRuntime | null = null;

export function setDesignRuntime(next: DesignRuntime) {
  runtime = next;
}

export function designRuntime(): DesignRuntime {
  if (!runtime) throw new Error("Event pieces are built inside PrismFloorplanEditor, which provides Pascal's builder and materials.");
  return runtime;
}
