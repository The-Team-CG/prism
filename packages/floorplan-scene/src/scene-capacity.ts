import type { FloorplanSceneDocument } from "@prism/types";
import { isHiddenInScene } from "./scene-visibility.js";

type Node = FloorplanSceneDocument["nodes"][string] & Record<string, unknown>;

const numberOr = (value: unknown, fallback: number) => (typeof value === "number" ? value : fallback);

function seatsOf(node: Node): number {
  if (node.type === "prism-table") return numberOr(node.seats, 0);
  if (node.type === "prism-seating-block") return numberOr(node.rows, 0) * numberOr(node.columns, 0);
  return 0;
}

export function sceneSeatCount(scene: FloorplanSceneDocument): number {
  return Object.values(scene.nodes as Record<string, Node>).reduce(
    (total, node) => total + (seatsOf(node) > 0 && !isHiddenInScene(scene, node.id) ? seatsOf(node) : 0),
    0,
  );
}

export function nextTableNumber(scene: FloorplanSceneDocument): number {
  const numbers = Object.values(scene.nodes as Record<string, Node>)
    .filter((node) => node.type === "prism-table" && typeof node.number === "number")
    .map((node) => node.number as number);
  return Math.max(0, ...numbers) + 1;
}

export function zoneSupplierIds(scene: FloorplanSceneDocument): string[] {
  const ids = Object.values(scene.nodes as Record<string, Node>)
    .filter((node) => node.type === "prism-zone" && Array.isArray(node.supplierIds))
    .flatMap((node) => (node.supplierIds as unknown[]).filter((id): id is string => typeof id === "string"));
  return [...new Set(ids)];
}
